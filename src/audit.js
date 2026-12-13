// Wallet exit audit: paper value (CoinGecko price x balance) vs what Jupiter would actually pay to sell it.
import { cg, num } from "./cg.js";
import { quote, USDC, USDC_DECIMALS } from "./jup.js";
import { walletHoldings } from "./rpc.js";

const pct = (x) => (x === null ? null : Math.round(x * 10000) / 100);
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

export async function auditWallet({ wallet, maxQuotes = 12 }) {
  const t0 = Date.now();
  const h = await walletHoldings(wallet);
  const mints = h.holdings.map((x) => x.mint);
  const prices = {}, vols = {}, meta = {};
  for (const c of chunk(mints, 30)) {
    const [sp, multi] = await Promise.all([
      cg("/onchain/simple/networks/solana/token_price/" + c.join(",") + "?include_24hr_vol=true"),
      cg("/onchain/networks/solana/tokens/multi/" + c.join(",")).catch(() => ({ data: [] })),
    ]);
    const a = sp.data.attributes;
    for (const m of c) {
      prices[m] = num(a.token_prices && a.token_prices[m]);
      vols[m] = num(a.h24_volume_usd && a.h24_volume_usd[m]);
    }
    for (const d of multi.data || []) meta[d.attributes.address] = { symbol: d.attributes.symbol, name: d.attributes.name, image: d.attributes.image_url || null, reserve: num(d.attributes.total_reserve_in_usd) };
  }
  const rows = h.holdings.map((x) => {
    const p = prices[x.mint];
    const m = meta[x.mint] || {};
    return { ...x, symbol: x.native ? "SOL" : m.symbol || null, name: x.native ? "Solana (native)" : m.name || null, image: m.image || null, priceUsd: p === undefined ? null : p, paperUsd: p === null || p === undefined ? null : x.ui * p, vol24Usd: vols[x.mint] === undefined ? null : vols[x.mint], reserveUsd: m.reserve === undefined ? null : m.reserve };
  }).sort((a, b) => (b.paperUsd || -1) - (a.paperUsd || -1));

  let quoted = 0;
  for (const r of rows) {
    if (r.paperUsd === null || r.paperUsd < 1) { r.exit = { skipped: r.paperUsd === null ? "no CoinGecko price" : "under $1" }; continue; }
    if (r.mint === USDC) { r.exit = { ok: true, exitUsd: r.ui, haircutPct: 0, note: "already USDC" }; continue; }
    if (quoted >= maxQuotes) { r.exit = { skipped: "outside top " + maxQuotes }; continue; }
    quoted++;
    const q = await quote(r.mint, USDC, r.raw);
    if (!q.ok) { r.exit = { ok: false, error: q.error }; continue; }
    const exitUsd = Number(q.outAmount) / 10 ** USDC_DECIMALS;
    r.exit = { ok: true, exitUsd, haircutPct: pct(1 - exitUsd / r.paperUsd), jupImpactPct: q.priceImpactPct === null ? null : pct(q.priceImpactPct), hops: q.hops, venues: q.venues };
    r.sizeVsVolumePct = r.vol24Usd ? pct(r.paperUsd / r.vol24Usd) : null;
  }
  const done = rows.filter((r) => r.exit && r.exit.ok);
  const paperQuoted = done.reduce((s, r) => s + r.paperUsd, 0);
  const exitQuoted = done.reduce((s, r) => s + r.exit.exitUsd, 0);
  return {
    wallet, slot: h.slot, tokenAccounts: h.tokenAccounts, holdings: rows.length,
    priced: rows.filter((r) => r.paperUsd !== null).length, unpriced: rows.filter((r) => r.paperUsd === null).length,
    paperTotalUsd: rows.reduce((s, r) => s + (r.paperUsd || 0), 0),
    paperQuotedUsd: paperQuoted, exitQuotedUsd: exitQuoted, haircutPct: paperQuoted ? pct(1 - exitQuoted / paperQuoted) : null,
    noRoute: rows.filter((r) => r.exit && r.exit.ok === false).length,
    rows, ms: Date.now() - t0, at: new Date().toISOString(),
  };
}
