import { Directive, input } from '@angular/core';
import { PHONE_QUERY } from '@core/config/breakpoints';

/** Something that opens, for example a Material date picker. */
interface Openable {
  open(): void;
}

/**
 * On phones, a tap anywhere on the host opens the picker.
 *
 * A compact date field has text smaller than 16px, and iOS zooms the page when
 * such an input gets focus. So the mobile styles turn the inputs off
 * (`.lg-toolbar-date`) and this directive opens the calendar instead.
 * Wider screens keep the standard behaviour: the user types in the inputs.
 */
@Directive({
  selector: '[appPickerTap]',
  host: {
    '(click)': 'onTap()',
  },
})
export class PickerTapDirective {
  readonly picker = input.required<Openable>({ alias: 'appPickerTap' });

  protected onTap(): void {
    if (window.matchMedia(PHONE_QUERY).matches) {
      this.picker().open();
    }
  }
}
