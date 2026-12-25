import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  NavigationStart,
  Router,
  RouterLink,
} from '@angular/router';
import { select, Store } from '@ngxs/store';
import { AuthActions, AuthState } from '@features/auth';
import { MonthPickerComponent } from '@shared/components';
import { SheetDragDirective } from '@shared/directives';
import { MenuItemProps } from '../main-layout/menu-item/menu-item.model';
import { BrandMark } from './brand-mark';
import { InstallBanner } from './install-banner';

/** A destination that the mobile shell can show: a leaf menu item with a route. */
interface MobileDestination {
  route: string;
  icon: string;
  label: string;
  shortLabel: string;
}

type PageDirection = 'forward' | 'back' | 'none';

/** Scroll distance after which the header shows its glass edge. */
const SCROLLED_AT = 6;
/** Scroll distance after which the context row can fold away. */
const CONDENSE_AFTER = 72;
/** Minimum scroll change that counts as a direction change. */
const DIRECTION_THRESHOLD = 6;

/**
 * Mobile app shell (Liquid Glass).
 *
 * - Floating glass header with a large title and the global month filter.
 * - Floating tab bar. A glass lens slides to the active tab.
 * - "More" bottom sheet for the other destinations, the install hint and the account.
 *
 * Styles: src/styles/mobile/_shell.scss
 */
@Component({
  selector: 'app-mobile-shell',
  imports: [
    RouterLink,
    MatIconModule,
    MonthPickerComponent,
    SheetDragDirective,
    InstallBanner,
    BrandMark,
  ],
  templateUrl: './mobile-shell.html',
  host: {
    '(document:keydown.escape)': 'closeMore()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MobileShell {
  private readonly router = inject(Router);
  private readonly store = inject(Store);

  readonly navigationItems = input<MenuItemProps[]>([]);

  private readonly content = viewChild<ElementRef<HTMLElement>>('content');
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  private readonly user = select(AuthState.user);

  /**
   * The page that the shell shows as active. It changes when a navigation starts,
   * so the tab, the title and the sheet react before the new page is ready.
   */
  readonly currentPath = signal(this.pathOf(this.router.url));
  /** The new page is not on screen yet. The old page fades. */
  readonly navigating = signal(false);
  readonly moreOpen = signal(false);
  readonly scrolled = signal(false);
  readonly condensed = signal(false);
  readonly direction = signal<PageDirection>('none');

  private lastScrollTop = 0;

  /** All leaf menu items, also the ones that the menu hides. */
  private readonly allLeaves = computed(() => this.leaves(this.navigationItems(), true));

  /** All visible leaf destinations in menu order. */
  private readonly destinations = computed<MobileDestination[]>(() =>
    this.leaves(this.navigationItems(), false)
      .filter((item): item is MenuItemProps & { route: string } => !!item.route)
      .map((item) => ({
        route: item.route,
        icon: item.icon ?? 'circle',
        label: item.label,
        shortLabel: item.shortLabel ?? item.label,
      })),
  );

  /** Destinations that have a place in the tab bar. */
  readonly tabs = computed(() => {
    const tabRoutes = new Set(
      this.allLeaves()
        .filter((item) => item.mobileTab && item.route)
        .map((item) => item.route),
    );
    return this.destinations().filter((destination) => tabRoutes.has(destination.route));
  });

  /** Destinations that live in the "More" sheet. */
  readonly moreItems = computed(() => {
    const tabRoutes = new Set(this.tabs().map((tab) => tab.route));
    return this.destinations().filter((destination) => !tabRoutes.has(destination.route));
  });

  /** Tabs plus the "More" button. */
  readonly tabCount = computed(() => this.tabs().length + 1);

  /** Index of the tab under the lens. The last index is "More". */
  readonly activeIndex = computed(() => {
    if (this.moreOpen()) {
      return this.tabs().length;
    }
    const index = this.tabs().findIndex((tab) => tab.route === this.currentPath());
    return index >= 0 ? index : this.tabs().length;
  });

  // The short label: the header is one compact row on a phone.
  // A page that the menu hides still has its title.
  readonly title = computed(() => {
    const item = this.allLeaves().find((leaf) => leaf.route === this.currentPath());
    return item ? (item.shortLabel ?? item.label) : 'HUE Transfers';
  });

  // The API sends `fullName`. Older sessions only have `username`.
  readonly userName = computed(() => {
    const user = this.user();
    return user?.fullName || user?.username || user?.email?.split('@')[0] || 'Guest';
  });
  readonly userEmail = computed(() => this.user()?.email ?? '');

  constructor() {
    // Move keyboard focus into the sheet when it opens.
    effect(() => this.sheet()?.nativeElement.focus({ preventScroll: true }));

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        // Set the direction before the new page is created. Its entrance reads it.
        const target = this.pathOf(event.url);
        this.direction.set(this.directionTo(target));
        this.navigating.set(target !== this.currentPath());
        this.currentPath.set(target);
        this.moreOpen.set(false);
      } else if (event instanceof NavigationEnd) {
        this.currentPath.set(this.pathOf(event.urlAfterRedirects));
        this.navigating.set(false);
        this.resetScroll();
      } else if (this.keepsOldPage(event)) {
        this.currentPath.set(this.pathOf(this.router.url));
        this.navigating.set(false);
      }
    });
  }

  onScroll(): void {
    const top = this.content()?.nativeElement.scrollTop ?? 0;
    const delta = top - this.lastScrollTop;

    this.scrolled.set(top > SCROLLED_AT);

    if (top <= CONDENSE_AFTER) {
      this.condensed.set(false);
    } else if (Math.abs(delta) > DIRECTION_THRESHOLD) {
      this.condensed.set(delta > 0);
    }

    if (Math.abs(delta) > DIRECTION_THRESHOLD || top <= 0) {
      this.lastScrollTop = Math.max(top, 0);
    }
  }

  onTabPress(route: string): void {
    if (route === this.currentPath()) {
      // Second press on the active tab: go back to the top, like native tab bars.
      this.content()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  toggleMore(): void {
    this.moreOpen.update((open) => !open);
  }

  openMore(): void {
    this.moreOpen.set(true);
  }

  closeMore(): void {
    this.moreOpen.set(false);
  }

  logout(): void {
    this.moreOpen.set(false);
    this.store.dispatch(new AuthActions.Logout());
  }

  /** Leaf menu items in menu order. Groups (for example Partners) are flattened. */
  private leaves(items: MenuItemProps[], includeHidden: boolean): MenuItemProps[] {
    return items.flatMap((item) => {
      if (item.hidden && !includeHidden) {
        return [];
      }
      return item.children?.length ? this.leaves(item.children, includeHidden) : [item];
    });
  }

  /** The navigation ended without a new page. A redirect or a newer navigation goes on. */
  private keepsOldPage(event: unknown): boolean {
    if (event instanceof NavigationCancel) {
      return (
        event.code !== NavigationCancellationCode.Redirect &&
        event.code !== NavigationCancellationCode.SupersededByNewNavigation
      );
    }
    return event instanceof NavigationError || event instanceof NavigationSkipped;
  }

  private pathOf(url: string): string {
    return url.split(/[?#]/)[0];
  }

  /** Tabs to the right enter from the right. Other pages rise from below. */
  private directionTo(targetPath: string): PageDirection {
    const tabs = this.tabs();
    const from = tabs.findIndex((tab) => tab.route === this.currentPath());
    const to = tabs.findIndex((tab) => tab.route === targetPath);

    if (from < 0 || to < 0 || from === to) {
      return 'none';
    }
    return to > from ? 'forward' : 'back';
  }

  private resetScroll(): void {
    this.content()?.nativeElement.scrollTo({ top: 0 });
    this.lastScrollTop = 0;
    this.scrolled.set(false);
    this.condensed.set(false);
  }
}
