/* Fees and sobra, as in the original app. No DOM code here. The court is charged per player. Shuttlecocks
   and extended courts are shared by everyone. What is collected beyond the costs is the sobra. */
export const DEFAULTS = { court: 190, price: 116, used: 0, ext: 0, extRate: 400, charge: 300 };
export const LIMITS = { court: 100000, price: 100000, used: 500, ext: 5, extRate: 100000, charge: 100000 };
const COUNTS = ['used', 'ext'];
const round = (n) => Math.round(n * 100) / 100;

/* An amount as people type it: 1,200 is a thousand, 12,5 is twelve and a half, and nothing is 0.
   Null when it is not an amount. */
export function amount(typed, max = Infinity) {
  let t = String(typed)
    .trim()
    .replace(/^₱\s*(?=.)/, '');
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replaceAll(',', '');
  else if (/^\d*,\d{1,2}$/.test(t)) t = t.replace(',', '.');
  return t === '' || /^(\d+\.?\d*|\.\d+)$/.test(t) ? Math.min(round(Number(t)), max) : null;
}
/* Saved fees, whatever state they are in. Anything unusable becomes the standard price. */
export function clean(raw) {
  const out = {};
  for (const [k, standard] of Object.entries(DEFAULTS)) {
    const n = raw?.[k];
    out[k] = Number.isFinite(n) && n >= 0 ? Math.min(round(n), LIMITS[k]) : standard;
    if (COUNTS.includes(k)) out[k] = Math.floor(out[k]);
  }
  return out;
}
/* players: how many pay. courts: how many there are, so no more than that can be extended. */
export function compute(fee, players, courts) {
  const f = clean(fee),
    ext = Math.min(f.ext, courts),
    courtTotal = f.court * players,
    shuttleTotal = f.price * f.used,
    extTotal = f.extRate * ext,
    costs = courtTotal + shuttleTotal + extTotal,
    collected = f.charge * players;
  return {
    ext,
    courtTotal: round(courtTotal),
    shuttleTotal: round(shuttleTotal),
    extTotal: round(extTotal),
    costs: round(costs),
    collected: round(collected),
    sobra: round(collected - costs),
    // What each has to pay to just cover the costs, rounded up to a whole peso.
    breakEven: players ? Math.ceil(round(costs / players)) : 0,
    // How many shuttlecocks the charge pays for once the courts are paid. Free ones never run out.
    maxShuttles: f.price ? Math.max(0, Math.floor(round(collected - courtTotal - extTotal) / f.price + 1e-9)) : null,
  };
}
