// A copy of a JSON answer with the named top-level fields set to null. Used so an idempotent route whose answer carries a
// one-time secret never keeps it in the idempotency store.
export function redactBody(body: unknown, fields: readonly string[]): unknown {
  if (fields.length === 0 || typeof body !== 'object' || body === null || Array.isArray(body)) return body;
  const copy: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  for (const field of fields) if (field in copy) copy[field] = null;
  return copy;
}
