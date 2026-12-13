const $ = (s) => document.querySelector(s);
const esc = (s) => String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MISS = '<span class="missing">missing</span>';
function usd(x, d) { if (x === null || x === undefined) return MISS; const a = Math.abs(x); const dd = d !== undefined ? d : a >= 1000 ? 0 : a >= 1 ? 2 : 6; return "$" + x.toLocaleString("en-US", { minimumFractionDigits: dd, maximumFractionDigits: dd }); }
function big(x) { if (x === null || x === undefined) return MISS; const a = Math.abs(x); if (a >= 1e9) return "$" + (x / 1e9).toFixed(2) + "B"; if (a >= 1e6) return "$" + (x / 1e6).toFixed(2) + "M"; if (a >= 1e3) return "$" + (x / 1e3).toFixed(1) + "K"; return usd(x); }
function pc(x) { if (x === null || x === undefined) return MISS; return (x > 0 ? "" : "") + x.toFixed(2) + "%"; }
function cls(x, lo, hi) { if (x === null || x === undefined) return ""; return x <= lo ? "good" : x <= hi ? "warn" : "bad"; }
function short(a) { return a.slice(0, 4) + "…" + a.slice(-4); }

document.querySelectorAll(".tab").forEach((b) => b.onclick = () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === b));
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", p.id === b.dataset.tab));
});
document.querySelectorAll(".presets a").forEach((a) => a.onclick = () => { $("#mint").value = a.dataset.m; });

function curve(ladder, budget, yours) {
  const pts = ladder.filter((r) => r.ok);
  if (!pts.length) return "";
  const W = 560, H = 220, P = 40;
  const xs = pts.map((r) => Math.log10(r.sizeUsd)), ys = pts.map((r) => r.roundTripPct);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(budget * 1.3, ...ys), y0 = Math.min(0, ...ys);
  const X = (v) => P + (v - x0) / (x1 - x0 || 1) * (W - P - 12), Y = (v) => H - 28 - (v - y0) / (y1 - y0 || 1) * (H - 46);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="max-width:640px">';
  s += '<line x1="' + P + '" x2="' + (W - 12) + '" y1="' + Y(budget) + '" y2="' + Y(budget) + '" stroke="#f5a524" stroke-dasharray="5 4"/><text x="' + (W - 14) + '" y="' + (Y(budget) - 6) + '" fill="#f5a524" font-size="11" text-anchor="end">your budget ' + budget + '%</text>';
  s += '<line x1="' + P + '" x2="' + (W - 12) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="#263041"/>';
  s += '<polyline fill="none" stroke="#8dc63f" stroke-width="2.5" points="' + pts.map((r) => X(Math.log10(r.sizeUsd)) + "," + Y(r.roundTripPct)).join(" ") + '"/>';
  pts.forEach((r) => {
    const me = yours && r.sizeUsd === yours.sizeUsd;
    s += '<circle cx="' + X(Math.log10(r.sizeUsd)) + '" cy="' + Y(r.roundTripPct) + '" r="' + (me ? 6 : 3.5) + '" fill="' + (me ? "#fff" : "#8dc63f") + '"/>';
    const anc = r === pts[pts.length - 1] ? "end" : r === pts[0] ? "start" : "middle";
    s += '<text x="' + X(Math.log10(r.sizeUsd)) + '" y="' + (H - 10) + '" fill="#8b98a9" font-size="10.5" text-anchor="' + anc + '">' + big(r.sizeUsd).replace(".0K", "K").replace("$100.00", "$100") + '</text>';
  });
  s += '<text x="6" y="16" fill="#8b98a9" font-size="11">round-trip cost %</text></svg>';
  return s;
}
function spark(series) {
  if (!series || series.length < 2) return '<div class="missing">No price history returned</div>';
  const W = 560, H = 90, v = series.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v);
  const X = (i) => 4 + i / (v.length - 1) * (W - 8), Y = (y) => H - 6 - (y - lo) / (hi - lo || 1) * (H - 12);
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="max-width:640px"><polyline fill="none" stroke="#5aa9ff" stroke-width="2" points="' + v.map((y, i) => X(i) + "," + Y(y)).join(" ") + '"/></svg>';
}

$("#planForm").onsubmit = async (e) => {
  e.preventDefault();
  const out = $("#planOut");
  out.innerHTML = '<div class="loading">Pulling CoinGecko data and asking Jupiter for real buy and sell quotes at 7+ sizes… (about 10–20 s)</div>';
  const q = new URLSearchParams({ mint: $("#mint").value.trim(), size: $("#size").value, budget: $("#budget").value });
  const r = await fetch("/api/plan?" + q).then((x) => x.json()).catch((err) => ({ error: String(err) }));
  if (r.error) { out.innerHTML = '<div class="card err">' + esc(r.error) + "</div>"; return; }
  const y = r.yours;
  const within = y && y.ok && y.roundTripPct <= r.budgetPct;
  let h = '<div class="card"><div class="tok">' + (r.image ? '<img src="' + esc(r.image) + '" alt="">' : "") + "<div><b>" + esc(r.name) + " (" + esc(r.symbol) + ")</b><div class=muted>" + esc(r.mint) + " · " + esc(r.program) + " · " + r.decimals + " decimals · slot " + r.slot + "</div></div></div>";
  h += '<p class="verdict">' + (y && y.ok ? "A " + usd(r.sizeUsd, 0) + " position costs " + pc(y.roundTripPct) + " to enter and exit right now. That is " + (within ? '<span class="good">inside</span>' : '<span class="bad">over</span>') + " your " + r.budgetPct + "% budget." : "No route for your size: " + esc(y && y.error)) + "</p>";
  h += '<div class="grid">';
  h += '<div class="kpi"><div class="l">Largest size inside budget</div><div class="v">' + (r.maxSize ? big(r.maxSize) : MISS) + '</div><div class="muted">' + esc(r.maxNote) + "</div></div>";
  h += '<div class="kpi"><div class="l">Entry premium vs CoinGecko</div><div class="v ' + cls(y && y.entryCostPct, 0.5, 2) + '">' + pc(y && y.entryCostPct) + "</div></div>";
  h += '<div class="kpi"><div class="l">Exit haircut vs CoinGecko</div><div class="v ' + cls(y && y.exitHaircutPct, 0.5, 2) + '">' + pc(y && y.exitHaircutPct) + "</div></div>";
  h += '<div class="kpi"><div class="l">Your size vs 24h volume</div><div class="v">' + pc(r.sizeVsVolumePct) + '</div><div class="muted">24h volume ' + big(r.vol24Usd) + "</div></div>";
  h += "</div><div class=src>Round trip = buy with USDC on Jupiter, then sell the exact tokens back. CoinGecko onchain price " + usd(r.priceUsd) + " is the reference.</div></div>";

  h += '<div class="card"><h3>Exit curve: what each size costs to get in and out</h3>' + curve(r.ladder, r.budgetPct, y);
  h += "<table><tr><th>Size</th><th>Entry premium</th><th>Exit haircut</th><th>Round trip</th><th>Jupiter-reported impact (buy / sell)</th><th>Route</th></tr>";
  r.ladder.forEach((l) => {
    if (!l.ok) { h += "<tr><td>" + usd(l.sizeUsd, 0) + '</td><td colspan="5" class="err">' + esc(l.error) + "</td></tr>"; return; }
    h += "<tr" + (l.sizeUsd === r.sizeUsd ? ' style="background:#1b2532"' : "") + "><td>" + usd(l.sizeUsd, 0) + "</td><td>" + pc(l.entryCostPct) + "</td><td>" + pc(l.exitHaircutPct) + '</td><td class="' + cls(l.roundTripPct, r.budgetPct * 0.5, r.budgetPct) + '"><b>' + pc(l.roundTripPct) + "</b></td><td>" + pc(l.jupImpactBuyPct) + " / " + pc(l.jupImpactSellPct) + '</td><td class="muted">' + esc(l.venues.slice(0, 3).join(", ")) + "</td></tr>";
  });
  h += "</table><div class=src>Live Jupiter quotes (nothing signed). Negative haircut = the route beat CoinGecko's pool price at that moment.</div></div>";

  h += '<div class="grid">';
  h += '<div class="card"><h3>Where the liquidity sits</h3><table><tr><th>Pool</th><th>DEX</th><th>Reserve</th><th>24h vol</th></tr>' + r.pools.slice(0, 6).map((p) => "<tr><td>" + esc(p.name) + "</td><td>" + esc(p.dex) + "</td><td>" + big(p.reserveUsd) + "</td><td>" + big(p.vol24) + "</td></tr>").join("") + "</table><div class=src>Top pool holds " + pc(r.topPoolSharePct) + " of reserves across " + r.poolCount + " pools listed by CoinGecko.</div></div>";
  h += '<div class="card"><h3>30-day price (top pool, daily close)</h3>' + spark(r.vol && r.vol.series) + "<table><tr><td>Median daily high–low range</td><td>" + pc(r.vol && r.vol.medianDayRangePct) + "</td></tr><tr><td>Worst day (close to close)</td><td>" + pc(r.vol && r.vol.worstDayPct) + "</td></tr><tr><td>Recent flow, top pool</td><td>" + (r.flow ? pc(r.flow.sellSharePct) + " sells across last " + r.flow.trades + " trades (" + r.flow.spanMinutes + " min)" : MISS) + "</td></tr></table></div>";
  h += '<div class="card"><h3>Token checks</h3><table><tr><td>Mint authority (Solana RPC)</td><td>' + (r.authCheck.mintAuthorityRpc ? '<span class="bad">live: ' + short(r.authCheck.mintAuthorityRpc) + "</span>" : '<span class="good">renounced</span>') + "</td></tr><tr><td>Freeze authority (Solana RPC)</td><td>" + (r.authCheck.freezeAuthorityRpc ? '<span class="bad">live: ' + short(r.authCheck.freezeAuthorityRpc) + "</span>" : '<span class="good">none</span>') + "</td></tr><tr><td>CoinGecko says mint / freeze</td><td>" + esc(r.authCheck.mintAuthorityCg === null ? "missing" : r.authCheck.mintAuthorityCg) + " / " + esc(r.authCheck.freezeAuthorityCg === null ? "missing" : r.authCheck.freezeAuthorityCg) + "</td></tr><tr><td>GT Score</td><td>" + (r.gtScore === null ? MISS : r.gtScore.toFixed(1)) + "</td></tr><tr><td>Holders</td><td>" + (r.holders === null ? MISS : r.holders.toLocaleString()) + "</td></tr><tr><td>Market cap / FDV</td><td>" + big(r.mcapUsd) + " / " + big(r.fdvUsd) + "</td></tr></table></div>";
  h += "</div><div class=src>Report built in " + (r.ms / 1000).toFixed(1) + " s at " + esc(r.at) + ".</div>";
  out.innerHTML = h;
};

$("#auditForm").onsubmit = async (e) => {
  e.preventDefault();
  const out = $("#auditOut");
  out.innerHTML = '<div class="loading">Reading balances from Solana, pricing them with CoinGecko, and quoting a full sell for the largest holdings…</div>';
  const r = await fetch("/api/audit?wallet=" + encodeURIComponent($("#wallet").value.trim())).then((x) => x.json()).catch((err) => ({ error: String(err) }));
  if (r.error) { out.innerHTML = '<div class="card err">' + esc(r.error) + "</div>"; return; }
  let h = '<div class="card"><div class=muted>' + esc(r.wallet) + " · slot " + r.slot + " · " + r.holdings + " holdings</div>";
  h += '<p class="verdict">On paper the quoted holdings are worth ' + big(r.paperQuotedUsd) + ". Selling each one in a single swap right now would return " + big(r.exitQuotedUsd) + ' (<span class="' + cls(r.haircutPct, 1, 5) + '">' + pc(r.haircutPct) + " haircut</span>).</p>";
  h += '<div class="grid"><div class="kpi"><div class="l">Paper value (all priced)</div><div class="v">' + big(r.paperTotalUsd) + '</div></div><div class="kpi"><div class="l">Exit value (quoted)</div><div class="v">' + big(r.exitQuotedUsd) + '</div></div><div class="kpi"><div class="l">Holdings with no CoinGecko price</div><div class="v">' + r.unpriced + '</div><div class="muted">shown as missing, not $0</div></div><div class="kpi"><div class="l">No sell route</div><div class="v">' + r.noRoute + "</div></div></div></div>";
  h += '<div class="card"><h3>Holding by holding</h3><table><tr><th>Token</th><th>Balance</th><th>Paper value</th><th>Exit value</th><th>Haircut</th><th>Kept</th><th>Size vs 24h vol</th></tr>';
  r.rows.slice(0, 25).forEach((x) => {
    const ex = x.exit || {};
    const kept = ex.ok && x.paperUsd ? Math.max(0, Math.min(1, ex.exitUsd / x.paperUsd)) : null;
    h += '<tr><td><div class="tok">' + (x.image ? '<img src="' + esc(x.image) + '" alt="">' : "") + "<span>" + esc(x.symbol || short(x.mint)) + "</span></div></td><td>" + x.ui.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "</td><td>" + big(x.paperUsd) + "</td><td>" + (ex.ok ? big(ex.exitUsd) : '<span class="missing">' + esc(ex.skipped || ex.error || "missing") + "</span>") + '</td><td class="' + cls(ex.haircutPct, 1, 5) + '">' + (ex.ok ? pc(ex.haircutPct) : "") + "</td><td>" + (kept === null ? "" : '<div class="bar"><i style="width:' + (kept * 100).toFixed(1) + '%"></i></div>') + "</td><td>" + (x.sizeVsVolumePct === undefined ? "" : pc(x.sizeVsVolumePct)) + "</td></tr>";
  });
  h += "</table><div class=src>Paper value = balance × CoinGecko onchain price. Exit value = Jupiter quote to sell the full balance into USDC in one swap (the worst case; splitting over time can do better). Top 12 holdings by value are quoted. Built in " + (r.ms / 1000).toFixed(1) + " s.</div></div>";
  out.innerHTML = h;
};
