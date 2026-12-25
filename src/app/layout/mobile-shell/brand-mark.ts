import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Logo mark of HUE Transfers: a car.
 * The path is the same as in the desktop navbar. The colour is the text colour of the parent.
 */
@Component({
  selector: 'app-brand-mark',
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M8 17h8M3 11l2-6h14l2 6M3 11v5a1 1 0 001 1h1m14-6v5a1 1 0 01-1 1h-1m-14 0h14M7 17a2 2 0 100-4 2 2 0 000 4zm10 0a2 2 0 100-4 2 2 0 000 4z"
      />
    </svg>
  `,
  host: { class: 'lg-brand-mark' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandMark {}
