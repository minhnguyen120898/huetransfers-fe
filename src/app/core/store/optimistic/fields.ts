/**
 * The fields that the request sends. JSON drops `undefined`, so the server keeps those fields.
 * Use it to build the optimistic changes of an update from its DTO.
 */
export function sentFields<T extends object>(dto: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(dto).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * The sent fields of `dto` that are in `fields`.
 * Use it when the server computes the other fields: those must wait for the server.
 */
export function pickSentFields<T extends object, K extends keyof T>(
  dto: T,
  fields: readonly K[],
): Partial<Pick<T, K>> {
  const picked: Partial<Pick<T, K>> = {};
  for (const field of fields) {
    if (dto[field] !== undefined) {
      picked[field] = dto[field];
    }
  }
  return picked;
}
