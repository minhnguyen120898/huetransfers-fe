import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { MOBILE_QUERY } from '@core/config/breakpoints';

/** The browser stops animation frames in a hidden page. Do not wait longer than this. */
const MAX_WAIT_MS = 100;

/**
 * Let the browser paint the pressed tab and start the sheet animation before the
 * router creates the new page. Creating a page blocks the main thread, so without
 * this pause a phone shows no reaction until the whole page is ready.
 */
export const afterPaintGuard: CanActivateChildFn = () => {
  const isFirstPage = !inject(Router).navigated;
  if (isFirstPage || !window.matchMedia(MOBILE_QUERY).matches) {
    return true;
  }
  return afterNextPaint().then(() => true);
};

function afterNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, MAX_WAIT_MS);
    // A frame callback runs before the paint. The task that it queues runs after the paint.
    requestAnimationFrame(() => setTimeout(resolve));
  });
}
