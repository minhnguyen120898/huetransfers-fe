import { signal } from '@angular/core';
import { StateContext } from '@ngxs/store';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

/**
 * Optimistic UI helpers for NGXS list states.
 *
 * Each helper changes the list first, then sends the request.
 * - Success: the server entity replaces the optimistic one.
 * - Failure: only this change is reverted. An update puts back only the fields
 *   that it changed, and only where they still hold its value. Changes that
 *   other actions made in the meantime stay.
 *
 * The helpers never set `loading`. A mutation must not hide the list.
 *
 * While a save is in flight its entity is "saving" (`isEntitySaving`). The UI
 * must not start a second save on that entity: two saves on one row cannot be
 * reverted in the right order.
 */

interface Entity {
  id: string;
}

/** Keys of S that hold an array of entities. */
type ListKey<S> = {
  [K in keyof S]: S[K] extends Entity[] ? K : never;
}[keyof S];

type ItemOf<S, K extends keyof S> = S[K] extends (infer T)[] ? T : never;

const OPTIMISTIC_ID_PREFIX = 'optimistic:';
let optimisticSequence = 0;

/** Temporary id for an entity that the server has not confirmed yet. */
function createOptimisticId(): string {
  optimisticSequence += 1;
  return `${OPTIMISTIC_ID_PREFIX}${Date.now()}-${optimisticSequence}`;
}

/** True when the entity only exists on the client (its create request is in flight). */
export function isOptimisticId(id: unknown): boolean {
  return typeof id === 'string' && id.startsWith(OPTIMISTIC_ID_PREFIX);
}

/**
 * Server id -> temporary id, for entities that were created optimistically in this session.
 * Only the newest entries stay: an old row is not on its way from "Saving…" to saved any more.
 */
const confirmedIds = new Map<string, string>();
const CONFIRMED_IDS_LIMIT = 200;

function rememberConfirmedId(serverId: string, tempId: string): void {
  confirmedIds.set(serverId, tempId);
  if (confirmedIds.size > CONFIRMED_IDS_LIMIT) {
    // A Map keeps insertion order, so the first key is the oldest.
    const oldest = confirmedIds.keys().next().value;
    if (oldest !== undefined) {
      confirmedIds.delete(oldest);
    }
  }
}

/**
 * Key that stays the same when the server entity replaces the temporary one.
 * Use it to track list rows, so that the row element is kept and does not animate out and in.
 */
export function stableEntityKey(id: unknown): unknown {
  return typeof id === 'string' ? (confirmedIds.get(id) ?? id) : id;
}

// ----- Saves in flight -----

let savesInFlight = 0;
/** Number of saves that started so far. It only goes up. */
let savesStarted = 0;
const settledListeners = new Set<() => void>();
/** Entity id -> number of saves in flight. A signal, so that templates update. */
const savingIds = signal<ReadonlyMap<string, number>>(new Map());

/** True while at least one optimistic save waits for the server. */
export function hasSavesInFlight(): boolean {
  return savesInFlight > 0;
}

/**
 * Number of optimistic saves that started so far. Compare two readings to learn
 * if a save started in between, also one that has already ended.
 */
export function countSavesStarted(): number {
  return savesStarted;
}

/** Emits once, and completes, when no optimistic save is in flight. */
export function savesSettled(): Observable<void> {
  return new Observable<void>((subscriber) => {
    const done = () => {
      subscriber.next();
      subscriber.complete();
    };
    if (savesInFlight === 0) {
      done();
      return undefined;
    }
    settledListeners.add(done);
    return () => settledListeners.delete(done);
  });
}

/**
 * True while a save for this entity waits for the server.
 * It reads a signal: a template that calls it updates when the save ends.
 */
export function isEntitySaving(id: unknown): boolean {
  return typeof id === 'string' && savingIds().has(id);
}

function countSaving(ids: readonly string[], delta: 1 | -1): void {
  if (ids.length === 0) {
    return;
  }
  const next = new Map(savingIds());
  for (const id of ids) {
    const count = (next.get(id) ?? 0) + delta;
    if (count > 0) {
      next.set(id, count);
    } else {
      next.delete(id);
    }
  }
  savingIds.set(next);
}

/**
 * Count the request as a save in flight, from now until it ends.
 * The count goes down before the caller sees the result. So a success handler
 * that reloads the list does not wait for its own request.
 */
function trackSave<R>(request: Observable<R>, ids: readonly string[] = []): Observable<R> {
  savesInFlight += 1;
  savesStarted += 1;
  countSaving(ids, 1);

  let ended = false;
  const end = () => {
    if (ended) {
      return;
    }
    ended = true;
    savesInFlight -= 1;
    countSaving(ids, -1);
    if (savesInFlight === 0) {
      const listeners = [...settledListeners];
      settledListeners.clear();
      listeners.forEach((listener) => listener());
    }
  };

  return request.pipe(tap({ next: end, error: end, complete: end, unsubscribe: end }));
}

/**
 * Undo one optimistic update on the current entity.
 * A field goes back to its old value only if this update changed it and it
 * still holds the value of this update. Other fields stay as they are.
 */
function revertFields(current: Entity, previous: Entity, optimistic: Entity): Entity {
  const now = current as unknown as Record<string, unknown>;
  const before = previous as unknown as Record<string, unknown>;
  const shown = optimistic as unknown as Record<string, unknown>;
  const restored: Record<string, unknown> = { ...now };
  let changed = false;

  for (const field of new Set([...Object.keys(before), ...Object.keys(shown)])) {
    if (before[field] !== shown[field] && now[field] === shown[field]) {
      restored[field] = before[field];
      changed = true;
    }
  }
  return changed ? (restored as unknown as Entity) : current;
}

/**
 * Replace the entity with the same id. A list that does not hold it stays as it is:
 * then the list on screen does not show the entity (filter, search, other page).
 */
export function replaceById<T extends Entity>(items: T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : items;
}

/**
 * True when the list on screen will contain a new entity.
 * New entities show on page 1. The server decides a search, so a search counts as "no".
 * Every other query field that is set must be equal to the same field of the entity.
 */
export function isShownByQuery(entity: object, query: object | null | undefined): boolean {
  if (!query) {
    return true;
  }
  const values = entity as Record<string, unknown>;
  return Object.entries(query).every(([field, wanted]) => {
    if (wanted === undefined || wanted === null || wanted === '' || field === 'limit') {
      return true;
    }
    if (field === 'page') {
      return wanted === 1;
    }
    return field !== 'search' && values[field] === wanted;
  });
}

// Inside the helpers a list is handled as Entity[]. The public types keep the real item type.
function readList<S>(ctx: StateContext<S>, key: keyof S): Entity[] {
  return ctx.getState()[key] as unknown as Entity[];
}

function writeList<S>(ctx: StateContext<S>, key: keyof S, items: Entity[]): void {
  ctx.patchState({ [key]: items } as unknown as Partial<S>);
}

export interface OptimisticUpdateConfig<S, K extends ListKey<S>, R> {
  /** State property that holds the list. */
  key: K;
  id: string;
  /** Fields to show immediately, or a function that builds the optimistic entity. */
  changes: Partial<ItemOf<S, K>> | ((current: ItemOf<S, K>) => ItemOf<S, K>);
  request: Observable<R>;
}

/**
 * Show the updated entity immediately. Undo the changed fields if the request fails.
 */
export function optimisticUpdate<S, K extends ListKey<S>, R>(
  ctx: StateContext<S>,
  config: OptimisticUpdateConfig<S, K, R>,
): Observable<R> {
  const { key, id, changes, request } = config;
  const previous = readList(ctx, key).find((item) => item.id === id);
  let optimistic: Entity | undefined;

  if (previous) {
    const next = (
      typeof changes === 'function'
        ? changes(previous as unknown as ItemOf<S, K>)
        : { ...previous, ...changes }
    ) as Entity;
    optimistic = next;
    writeList(
      ctx,
      key,
      readList(ctx, key).map((item) => (item.id === id ? next : item)),
    );
  }

  return trackSave(request, [id]).pipe(
    catchError((error) => {
      if (previous && optimistic) {
        const shown = optimistic;
        writeList(
          ctx,
          key,
          readList(ctx, key).map((item) =>
            item.id === id ? revertFields(item, previous, shown) : item,
          ),
        );
      }
      return throwError(() => error);
    }),
  );
}

export interface OptimisticUpdateManyConfig<S, K extends ListKey<S>, R> {
  key: K;
  ids: readonly string[];
  /** Fields to show immediately on every entity. */
  changes: Partial<ItemOf<S, K>>;
  request: Observable<R>;
}

/**
 * Show the same change on several entities immediately (one request for all).
 * Undo the changed fields on each of them if the request fails.
 */
export function optimisticUpdateMany<S, K extends ListKey<S>, R>(
  ctx: StateContext<S>,
  config: OptimisticUpdateManyConfig<S, K, R>,
): Observable<R> {
  const { key, ids, changes, request } = config;
  const wanted = new Set(ids);
  const previousById = new Map(
    readList(ctx, key)
      .filter((item) => wanted.has(item.id))
      .map((item) => [item.id, item]),
  );
  const show = (item: Entity) => ({ ...item, ...changes }) as Entity;

  if (previousById.size > 0) {
    writeList(
      ctx,
      key,
      readList(ctx, key).map((item) => (previousById.has(item.id) ? show(item) : item)),
    );
  }

  return trackSave(request, [...previousById.keys()]).pipe(
    catchError((error) => {
      writeList(
        ctx,
        key,
        readList(ctx, key).map((item) => {
          const previous = previousById.get(item.id);
          return previous ? revertFields(item, previous, show(previous)) : item;
        }),
      );
      return throwError(() => error);
    }),
  );
}

export interface OptimisticRemoveConfig<S, K extends ListKey<S>, R> {
  key: K;
  id: string;
  request: Observable<R>;
}

/**
 * Remove the entity immediately. Put it back at its old position if the request fails.
 */
export function optimisticRemove<S, K extends ListKey<S>, R>(
  ctx: StateContext<S>,
  config: OptimisticRemoveConfig<S, K, R>,
): Observable<R> {
  const { key, id, request } = config;
  const before = readList(ctx, key);
  const index = before.findIndex((item) => item.id === id);
  const removed = index >= 0 ? before[index] : undefined;

  if (removed) {
    writeList(
      ctx,
      key,
      before.filter((item) => item.id !== id),
    );
  }

  return trackSave(request).pipe(
    catchError((error) => {
      const current = readList(ctx, key);
      if (removed && !current.some((item) => item.id === id)) {
        const restored = [...current];
        restored.splice(Math.min(index, restored.length), 0, removed);
        writeList(ctx, key, restored);
      }
      return throwError(() => error);
    }),
  );
}

export interface OptimisticAddConfig<S, K extends ListKey<S>, R> {
  key: K;
  /** Entity to show while the request is in flight. Its id is replaced by a temporary id. */
  draft: Omit<ItemOf<S, K>, 'id'>;
  request: Observable<R>;
  /** Where to show the new entity. Default: 'end'. */
  position?: 'start' | 'end';
  /**
   * Query of the list on screen. When the list would not contain the new entity
   * (`isShownByQuery`), no temporary entity shows and only the request runs.
   */
  query?: object | null;
}

/**
 * Show the new entity immediately with a temporary id.
 * Success: the server entity takes its place. Failure: the temporary entity is removed.
 */
export function optimisticAdd<S, K extends ListKey<S>, R extends Entity>(
  ctx: StateContext<S>,
  config: OptimisticAddConfig<S, K, R>,
): Observable<R> {
  const { key, draft, request, position = 'end' } = config;
  if (!isShownByQuery(draft, config.query)) {
    return trackSave(request);
  }
  const tempId = createOptimisticId();
  const temp = { ...draft, id: tempId } as Entity;
  const before = readList(ctx, key);

  writeList(ctx, key, position === 'start' ? [temp, ...before] : [...before, temp]);

  return trackSave(request).pipe(
    tap((saved) => {
      const current = readList(ctx, key);
      // A list reload can remove the temporary entity. Then the list is already up to date.
      if (!current.some((item) => item.id === tempId)) {
        return;
      }
      rememberConfirmedId(saved.id, tempId);
      writeList(
        ctx,
        key,
        current
          .filter((item) => item.id !== saved.id)
          .map((item) => (item.id === tempId ? saved : item)),
      );
    }),
    catchError((error) => {
      writeList(
        ctx,
        key,
        readList(ctx, key).filter((item) => item.id !== tempId),
      );
      return throwError(() => error);
    }),
  );
}
