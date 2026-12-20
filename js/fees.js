/* ---------- fees and sobra ----------
   No DOM code here. The court fee is charged per player. Shuttlecocks and court extensions
   are shared by everyone. Whatever is collected beyond the costs is the sobra (the organizer's). */
const Fees = (() => {
  const DEFAULTS = { court: 190, price: 116, used: 0, ext: 0, extRate: 400, charge: 300 };
  const LIMITS = { court: 100000, price: 100000, used: 500, ext: 5, extRate: 100000, charge: 100000 };

  /* A usable amount: a whole or decimal number from 0 up. Anything else becomes the fallback. */
  function num(v, fallback, max) {
    const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.min(Math.round(n * 100) / 100, max);
  }
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    Object.keys(DEFAULTS).forEach((k) => {
      out[k] = num(r[k], DEFAULTS[k], LIMITS[k]);
      if (k === 'used' || k === 'ext') out[k] = Math.floor(out[k]);
    });
    return out;
  }

  /* players: how many pay. courts: how many courts there are (extension is capped by this). */
  function compute(fee, players, courts) {
    const f = clean(fee);
    const p = Math.max(0, Math.floor(players) || 0);
    const ext = Math.min(f.ext, Math.max(0, Math.floor(courts) || 0));
    const courtTotal = f.court * p,
      shuttleTotal = f.price * f.used,
      extTotal = f.extRate * ext;
    const costs = courtTotal + shuttleTotal + extTotal;
    const collected = f.charge * p;
    const round2 = (n) => Math.round(n * 100) / 100;
    return {
      players: p,
      ext,
      courtTotal: round2(courtTotal),
      shuttleTotal: round2(shuttleTotal),
      extTotal: round2(extTotal),
      costs: round2(costs),
      /* The fee per head that just covers the costs, rounded up to a whole peso. */
      breakEven: p ? Math.ceil(round2(costs / p) - 1e-9) : 0,
      collected: round2(collected),
      sobra: round2(collected - costs),
      /* Shuttlecocks the charge can pay for after the court and extension, with no sobra left. */
      maxShuttles: f.price > 0 && p ? Math.max(0, Math.floor(round2(collected - courtTotal - extTotal) / f.price + 1e-9)) : 0,
    };
  }

  return { DEFAULTS, clean, compute, num };
})();
if (typeof module !== 'undefined') module.exports = Fees;
