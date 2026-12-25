import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StorageService } from '@core/services/storage';

/** After the user closes the banner, wait this long before it shows again. */
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

/** iPhone, iPod touch and iPad. iPadOS reports a Mac user agent, but a Mac has no touch points. */
function isIosDevice(): boolean {
  const userAgent = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  );
}

/** True when the app runs from the Home Screen. */
function isInstalled(): boolean {
  const iosNavigator = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches || iosNavigator.standalone === true
  );
}

/**
 * Install hint for iPhone and iPad. It is part of the "More" sheet.
 *
 * iOS has no install prompt that a page can open. The user must use
 * Share > Add to Home Screen, so the banner shows these two steps.
 * It does not show when the app is already installed, or for two weeks after "Dismiss".
 *
 * Styles: src/styles/mobile/_shell.scss
 */
@Component({
  selector: 'app-install-banner',
  imports: [MatIconModule],
  template: `
    @if (visible()) {
      <aside class="lg-install" aria-label="Install the app" animate.leave="lg-install-out">
        <img class="lg-install__icon" src="icons/icon-96x96.png" alt="" width="44" height="44" />
        <div class="lg-install__text">
          <strong>Install HUE Transfers</strong>
          <span>
            Tap
            <mat-icon fontSet="material-icons-outlined" aria-hidden="true">ios_share</mat-icon>
            Share, then “Add to Home Screen”.
          </span>
        </div>
        <button type="button" class="lg-install__close" aria-label="Dismiss" (click)="dismiss()">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </aside>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallBanner {
  private readonly storage = inject(StorageService);

  protected readonly visible = signal(this.shouldShow());

  protected dismiss(): void {
    this.storage.setInstallBannerDismissedAt(Date.now());
    this.visible.set(false);
  }

  private shouldShow(): boolean {
    if (!isIosDevice() || isInstalled()) {
      return false;
    }
    const dismissedAt = this.storage.getInstallBannerDismissedAt();
    return dismissedAt === null || Date.now() - dismissedAt > SNOOZE_MS;
  }
}
