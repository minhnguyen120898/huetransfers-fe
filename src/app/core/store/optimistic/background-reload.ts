import { EMPTY, Observable } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { countSavesStarted, hasSavesInFlight, savesSettled } from './optimistic';

/**
 * Loads a list again after a mutation, without `loading`. The table stays visible.
 *
 * A reload replaces the list with server data. So it must not run while an
 * optimistic save is in flight: the row on screen would jump back to the old
 * server value, or a "Saving…" row would disappear. The reloader waits until
 * all saves have ended. If a save starts while the reload is in flight, the
 * response can be older than that save. So the response is dropped and the list
 * loads again, also when that save has already ended.
 *
 * Use one reloader per list. Call `cancel()` when the user loads the list
 * (new page, filter, search), so that an older reload cannot overwrite it.
 */
export class BackgroundReloader {
  /** Number of the newest reload. An older reload must not overwrite a newer one. */
  private newest = 0;

  /** Drop a reload that waits or is in flight. */
  cancel(): void {
    this.newest += 1;
  }

  /**
   * @param load Request for the list. It is called when no save is in flight.
   * @param apply Writes the response to the state.
   * @returns An Observable that completes when the reload ends. It never fails:
   *   the list on screen already shows the change, so a failed reload must not hide it.
   */
  reload<R>(load: () => Observable<R>, apply: (response: R) => void): Observable<never> {
    this.newest += 1;
    return this.run(this.newest, load, apply);
  }

  private run<R>(
    runId: number,
    load: () => Observable<R>,
    apply: (response: R) => void,
  ): Observable<never> {
    return savesSettled().pipe(
      switchMap(() => {
        if (runId !== this.newest) {
          return EMPTY;
        }
        const savesBefore = countSavesStarted();
        return load().pipe(
          switchMap((response) => {
            if (runId !== this.newest) {
              return EMPTY;
            }
            if (hasSavesInFlight() || countSavesStarted() !== savesBefore) {
              return this.run(runId, load, apply);
            }
            apply(response);
            return EMPTY;
          }),
          catchError(() => EMPTY),
        );
      }),
    );
  }
}
