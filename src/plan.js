// Position planner: what does it really cost to get in AND out of a Solana token at a given size?
import { cg, num } from "./cg.js";
import { quote, USDC, USDC_DECIMALS } from "./jup.js";
import { mintInfo } from "./rpc.js";

export const LADDER = [100, 1000, 5000, 10000, 25000, 50000, 100000];
const pct = (x) => (x === null ? null : Math.round(x * 10000) / 100);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export async function roundTrip(mint, decimals, cgPrice, sizeUsd) {
  const inRaw = BigInt(Math.round(sizeUsd * 10 ** USDC_DECIMALS));
  const buy = await quote(USDC, mint, inRaw);
  if (!buy.ok) return { sizeUsd, ok: false, error: "buy quote: " + buy.error };
  const sell = await quote(mint, USDC, buy.outAmount);
  if (!sell.ok) return { sizeUsd, ok: false, error: "sell quote: " + sell.error };
  const tokens = Number(buy.outAmount) / 10 ** decimals;
  const exitUsd = Number(sell.outAmount) / 10 ** USDC_DECIMALS;
  const paper = cgPrice === null ? null : tokens * cgPrice;
  return {
    sizeUsd, ok: true, tokens, exitUsd,
    paperUsd: paper,
    entryCostPct: paper === null ? null : pct(1 - paper / sizeUsd),
    exitHaircutPct: paper === null ? null : pct(1 - exitUsd / paper),
    roundTripPct: pct(1 - exitUsd / sizeUsd),
    jupImpactBuyPct: buy.priceImpactPct === null ? null : pct(buy.priceImpactPct),
    jupImpactSellPct: sell.priceImpactPct === null ? null : pct(sell.priceImpactPct),
    hopsBuy: buy.hops, hopsSell: sell.hops, venues: [...new Set([...buy.venues, ...sell.venues])],
  };
}

export async function planPosition({ mint, sizeUsd = 1000, budgetPct = 2 }) {
  const t0 = Date.now();
  if (mint === USDC) throw new Error("USDC is the quote currency; pick another token");
  const [multi, info, pools, chain] = await Promise.all([
    cg("/onchain/networks/solana/tokens/multi/" + mint + "?include=top_pools"),
    cg("/onchain/networks/solana/tokens/" + mint + "/info").catch((e) => ({ error: e.message })),
    cg("/onchain/networks/solana/tokens/" + mint + "/pools?page=1").catch((e) => ({ error: e.message, data: [] })),
    mintInfo(mint),
  ]);
  if (!chain || !chain.isMint) throw new Error("Not an SPL mint on Solana mainnet (checked via RPC)");
  const tok = multi.data && multi.data[0] ? multi.data[0].attributes : null;
  if (!tok) throw new Error("CoinGecko has no onchain data for this mint");
  const price = num(tok.price_usd);
  const vol24 = num(tok.volume_usd && tok.volume_usd.h24);
  const decimals = chain.decimals;
  const ia = info && info.data ? info.data.attributes : {};

  // pools
  const poolRows = (pools.data || []).map((p) => {
    const a = p.attributes;
    return {
      address: a.address, name: a.name, dex: p.relationships && p.relationships.dex ? p.relationships.dex.data.id : null,
      reserveUsd: num(a.reserve_in_usd), vol24: num(a.volume_usd && a.volume_usd.h24), createdAt: a.pool_created_at,
      buys24: a.transactions && a.transactions.h24 ? a.transactions.h24.buys : null,
      sells24: a.transactions && a.transactions.h24 ? a.transactions.h24.sells : null,
    };
  });
  const totalPoolReserve = poolRows.reduce((s, p) => s + (p.reserveUsd || 0), 0);
  const top = poolRows[0] || null;

  // history + flow from the top pool
  let vol = null, flow = null;
  if (top) {
    const [o, t] = await Promise.all([
      cg("/onchain/networks/solana/pools/" + top.address + "/ohlcv/day?limit=30&currency=usd&token=" + mint).catch(() => null),
      cg("/onchain/networks/solana/pools/" + top.address + "/trades?token=" + mint).catch(() => null),
    ]);
    const list = o && o.data ? o.data.attributes.ohlcv_list : [];
    if (list.length) {
      const ranges = list.filter((c) => c[1] > 0).map((c) => (c[2] - c[3]) / c[1]);
      const sorted = [...list].sort((a, b) => a[0] - b[0]);
      const moves = [];
      for (let i = 1; i < sorted.length; i++) if (sorted[i - 1][4] > 0) moves.push(sorted[i][4] / sorted[i - 1][4] - 1);
      vol = { candles: list.length, medianDayRangePct: pct(median(ranges)), worstDayPct: moves.length ? pct(Math.min(...moves)) : null, bestDayPct: moves.length ? pct(Math.max(...moves)) : null, series: sorted.map((c) => [c[0], c[4]]) };
    }
    const trades = t && t.data ? t.data.map((d) => d.attributes) : [];
    if (trades.length) {
      let buyUsd = 0, sellUsd = 0;
      for (const tr of trades) { const v = num(tr.volume_in_usd) || 0; if (tr.kind === "sell") sellUsd += v; else buyUsd += v; }
      const ts = trades.map((tr) => Date.parse(tr.block_timestamp)).filter(Boolean);
      flow = { trades: trades.length, buyUsd, sellUsd, sellSharePct: buyUsd + sellUsd ? pct(sellUsd / (buyUsd + sellUsd)) : null, spanMinutes: ts.length ? Math.round((Math.max(...ts) - Math.min(...ts)) / 60000) : null };
    }
  }

  // ladder of real Jupiter round-trip quotes
  const sizes = [...new Set([...LADDER, sizeUsd])].sort((a, b) => a - b);
  const ladder = [];
  for (const s of sizes) ladder.push(await roundTrip(mint, decimals, price, s));
  const yours = ladder.find((r) => r.sizeUsd === sizeUsd);

  // largest size whose round trip stays within the budget (bisection between ladder points)
  let maxSize = null, maxNote = "";
  const okRows = ladder.filter((r) => r.ok);
  const firstOver = okRows.find((r) => r.roundTripPct > budgetPct);
  if (!okRows.length) maxNote = "no route";
  else if (!firstOver) { maxSize = okRows[okRows.length - 1].sizeUsd; maxNote = "at least (top of ladder)"; }
  else {
    const below = okRows.filter((r) => r.sizeUsd < firstOver.sizeUsd && r.roundTripPct <= budgetPct).pop();
    let lo = below ? below.sizeUsd : 10, hi = firstOver.sizeUsd;
    if (!below) { const r10 = await roundTrip(mint, decimals, price, 10); if (!r10.ok || r10.roundTripPct > budgetPct) { lo = 0; hi = 10; } }
    if (lo > 0) for (let i = 0; i < 5; i++) { const mid = Math.round((lo + hi) / 2); const r = await roundTrip(mint, decimals, price, mid); if (r.ok && r.roundTripPct <= budgetPct) lo = mid; else hi = mid; }
    maxSize = lo; maxNote = lo === 0 ? "even $10 is over budget" : "bisected";
  }

  const authCheck = {
    mintAuthorityRpc: chain.mintAuthority, freezeAuthorityRpc: chain.freezeAuthority,
    mintAuthorityCg: ia.mint_authority === undefined ? null : ia.mint_authority, freezeAuthorityCg: ia.freeze_authority === undefined ? null : ia.freeze_authority,
  };

  return {
    mint, symbol: tok.symbol, name: tok.name, image: tok.image_url || null, decimals, program: chain.program, slot: chain.slot,
    priceUsd: price, vol24Usd: vol24, reserveUsd: num(tok.total_reserve_in_usd), mcapUsd: num(tok.market_cap_usd), fdvUsd: num(tok.fdv_usd),
    gtScore: num(ia.gt_score), holders: ia.holders && ia.holders.count !== undefined ? ia.holders.count : null,
    authCheck, pools: poolRows.slice(0, 8), poolCount: poolRows.length, topPoolSharePct: top && totalPoolReserve ? pct((top.reserveUsd || 0) / totalPoolReserve) : null,
    vol, flow, sizeUsd, budgetPct, ladder, yours, maxSize, maxNote,
    sizeVsVolumePct: vol24 ? pct(sizeUsd / vol24) : null,
    daysToExitAt10pct: vol24 ? Math.round((sizeUsd / (0.1 * vol24)) * 100) / 100 : null,
    ms: Date.now() - t0, at: new Date().toISOString(),
  };
}
