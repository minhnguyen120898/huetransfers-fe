import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatCardAppearance, MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { TableHeaderActions, TableHeaderLayout, TableHeaderTitle } from '../table-header';

/**
 * Card with a toolbar (title, filters, actions) above a table.
 *
 * On phones the card has no surface and the toolbar is one row. Filters that a
 * feature wraps in `.lg-filters` fold away behind a filter button. A search bar
 * that a feature wraps in `.lg-search-fold` folds away behind a search button.
 * A search bar can also fold with the filters: wrap it in `.lg-filters`.
 */
@Component({
  selector: 'app-table-card',
  imports: [MatCardModule, MatIconModule, TableHeaderLayout, TableHeaderTitle, TableHeaderActions],
  template: `
    <mat-card [appearance]="appearance()" class="lg-bare w-full overflow-hidden">
      <div class="px-4">
        <ng-content select="[header]"></ng-content>
      </div>
      <app-table-header-layout
        class="lg-toolbar"
        [class.is-filters-open]="filtersOpen()"
        [class.is-search-open]="searchOpen()"
      >
        @if (title()) {
          <app-table-header-title class="lg-toolbar__title flex-shrink-0">{{
            title()
          }}</app-table-header-title>
        }
        <app-table-header-actions class="w-full">
          <ng-content select="[actions]"></ng-content>
        </app-table-header-actions>
        @if (hasSearchFold()) {
          <button
            type="button"
            class="lg-filter-toggle lg-search-toggle"
            [attr.aria-expanded]="searchOpen()"
            [attr.aria-label]="searchOpen() ? 'Hide search' : 'Show search'"
            (click)="toggleSearch()"
          >
            <mat-icon aria-hidden="true">search</mat-icon>
          </button>
        }
        @if (hasFilters()) {
          <button
            type="button"
            class="lg-filter-toggle"
            [class.has-term]="foldedTerm()"
            [attr.aria-expanded]="filtersOpen()"
            [attr.aria-label]="(filtersOpen() ? 'Hide ' : 'Show ') + filtersName()"
            (click)="toggleFilters()"
          >
            <mat-icon aria-hidden="true">{{ filtersIcon() }}</mat-icon>
          </button>
        }
      </app-table-header-layout>

      <ng-content select="[table]"></ng-content>
    </mat-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableCard {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  public readonly title = input<string>('');
  public readonly appearance = input<MatCardAppearance>('outlined');

  /** True when the projected toolbar has filters that fold away on phones. */
  protected readonly hasFilters = signal(false);
  protected readonly filtersOpen = signal(false);

  /** True when the search bar folds away together with the filters. */
  protected readonly filtersHoldSearch = signal(false);
  protected readonly filtersName = computed(() =>
    this.filtersHoldSearch() ? 'search and filters' : 'filters',
  );
  protected readonly filtersIcon = computed(() =>
    this.filtersHoldSearch() ? 'manage_search' : 'tune',
  );
  /** True while the filters are closed and their search bar holds a term. The button shows a dot. */
  protected readonly foldedTerm = signal(false);

  /** True when the projected toolbar has a search bar that folds away on phones. */
  protected readonly hasSearchFold = signal(false);
  protected readonly searchOpen = signal(false);

  constructor() {
    afterNextRender(() => {
      const toolbar = this.host.nativeElement.querySelector('.lg-toolbar');
      if (!toolbar) {
        return;
      }
      const detect = () => {
        this.hasFilters.set(!!toolbar.querySelector('.lg-filters'));
        this.filtersHoldSearch.set(!!toolbar.querySelector('.lg-filters app-search-bar'));
        this.hasSearchFold.set(!!toolbar.querySelector('.lg-search-fold'));
      };
      detect();

      // A feature can render its filters later, for example inside `@if`.
      const observer = new MutationObserver(detect);
      observer.observe(toolbar, { childList: true, subtree: true });
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /**
   * The filters always open and close. No focus on open: the keyboard would
   * cover the filters. A search term that folds away shows as a dot on the button.
   */
  protected toggleFilters(): void {
    const input = this.host.nativeElement.querySelector<HTMLInputElement>(
      '.lg-filters app-search-bar input',
    );
    this.filtersOpen.update((open) => !open);
    this.foldedTerm.set(!this.filtersOpen() && !!input?.value);
  }

  /** The search row gets focus on open. It stays open while it holds a term. */
  protected toggleSearch(): void {
    const input = this.host.nativeElement.querySelector<HTMLInputElement>('.lg-search-fold input');

    // A search term is active: keep the field on screen, so the user sees why the list is short.
    if (this.searchOpen() && input?.value) {
      input.focus();
      return;
    }

    this.searchOpen.update((open) => !open);
    if (this.searchOpen() && input) {
      // Render now, so that the field is on screen before it gets focus.
      // iOS opens the keyboard only when focus happens inside the tap.
      this.changeDetector.detectChanges();
      input.focus();
    }
  }
}
