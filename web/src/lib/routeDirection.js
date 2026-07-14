/**
 * Resolve a stop's coarse Route Direction from UmoIQ's per-stop `directions`
 * array (as returned by GET /umo_routes/routes/:route/stops). Takes the
 * first listed direction and strips the `_varN` loop-tail variant suffix
 * (e.g. "B_0_var1" -> "B_0") — see ADR-0006 and CONTEXT.md ("Route
 * Direction") for why the variant is deliberately dropped.
 */
export function resolveDirectionId(stop) {
  const first = stop?.directions?.[0];
  if (!first) return null;
  return first.split("_var")[0];
}
