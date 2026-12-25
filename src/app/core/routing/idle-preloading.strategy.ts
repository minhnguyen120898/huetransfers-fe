import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { catchError, Observable, of, switchMap } from 'rxjs';

/** Safari has no `requestIdleCallback`. Wait this long there. */
const FALLBACK_DELAY_MS = 1500;
/** Start at the latest after this time, also when the page stays busy. */
const IDLE_TIMEOUT_MS = 4000;

/**
 * Load the code of the other pages while the browser is idle.
 *
 * The first press on a tab then does not wait for the network, and the
 * preload does not compete with the first page and its data.
 */
@Injectable({ providedIn: 'root' })
export class IdlePreloadingStrategy implements PreloadingStrategy {
  preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
    return whenIdle().pipe(
      switchMap(() => load()),
      // A failed preload is not a problem: the navigation loads the page again.
      catchError(() => of(null)),
    );
  }
}

function whenIdle(): Observable<void> {
  return new Observable<void>((subscriber) => {
    const done = () => {
      subscriber.next();
      subscriber.complete();
    };

    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(done, { timeout: IDLE_TIMEOUT_MS });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(done, FALLBACK_DELAY_MS);
    return () => clearTimeout(id);
  });
}
