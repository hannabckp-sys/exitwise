// Smoke test with live data. Prints figures only, never the API key.
import { planPosition } from "../src/plan.js";
import { auditWallet } from "../src/audit.js";
import { callLog } from "../src/cg.js";
import { jupLog } from "../src/jup.js";
const tokens = { JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", PYTH: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", PENGU: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv" };
for (const [k, m] of Object.entries(tokens)) {
  try {
    const r = await planPosition({ mint: m, sizeUsd: 1000, budgetPct: 1 });
    const l = Object.fromEntries(r.ladder.map((x) => [x.sizeUsd, x.ok ? x.roundTripPct : x.error]));
    console.log(k, r.symbol, "price", r.priceUsd, "vol24", Math.round(r.vol24Usd), "rt@1k", l[1000], "rt@10k", l[10000], "rt@100k", l[100000], "max@1%", r.maxSize, r.maxNote, "jupImpact@1k", r.yours.jupImpactBuyPct + "/" + r.yours.jupImpactSellPct, "mintAuth", r.authCheck.mintAuthorityRpc ? "live" : "none", "ms", r.ms);
  } catch (e) { console.log(k, "ERR", e.message); }
}
for (const bad of ["11111111111111111111111111111111", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"]) {
  try { await planPosition({ mint: bad, sizeUsd: 1000, budgetPct: 1 }); console.log("expected error, got data for", bad); } catch (e) { console.log("rejects", bad.slice(0, 6), "->", e.message); }
}
const w = process.argv[2];
if (w) { const a = await auditWallet({ wallet: w }); console.log("audit", a.holdings, "holdings,", a.unpriced, "unpriced, paper(quoted)", Math.round(a.paperQuotedUsd), "exit", Math.round(a.exitQuotedUsd), "haircut", a.haircutPct + "%", "noRoute", a.noRoute, "ms", a.ms); }
const ms = callLog.map((c) => c.ms).sort((a, b) => a - b);
console.log("CoinGecko calls", callLog.length, "non-200", callLog.filter((c) => c.status !== 200).length, "median ms", ms[Math.floor(ms.length / 2)], "| Jupiter quotes", jupLog.length, "non-200", jupLog.filter((j) => j.status !== 200).length);
