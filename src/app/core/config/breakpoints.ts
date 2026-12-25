/**
 * Layout breakpoints as media queries. The mobile styles use the same values
 * (`$mobile` and `$phone` in src/styles/mobile/_tokens.scss). Change both together.
 */

/** Phones and tablets: the app uses the mobile shell. */
export const MOBILE_QUERY = '(max-width: 1023px)';

/** Phones: dialogs are bottom sheets and toolbars are one row. */
export const PHONE_QUERY = '(max-width: 767px)';
