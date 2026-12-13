// Jupiter swap quotes (Solana DEX aggregator). Quote only: nothing is signed or sent.
const QUOTE = "https://lite-api.jup.ag/swap/v1/quote";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;
let last = 0;
export const jupLog = [];

export async function quote(inputMint, outputMint, amountRaw) {
  // keep under the free lite-api rate limit
  const wait = Math.max(0, last + 350 - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = QUOTE + "?inputMint=" + inputMint + "&outputMint=" + outputMint + "&amount=" + BigInt(amountRaw).toString() + "&slippageBps=5000&restrictIntermediateTokens=true";
  const t0 = Date.now();
  let res, body;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(url);
    body = await res.json().catch(() => ({}));
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  jupLog.push({ status: res.status, ms: Date.now() - t0 });
  if (jupLog.length > 500) jupLog.shift();
  if (!res.ok) return { ok: false, status: res.status, error: body.error || body.errorCode || "quote failed" };
  return {
    ok: true,
    inAmount: body.inAmount,
    outAmount: body.outAmount,
    priceImpactPct: body.priceImpactPct === undefined ? null : Number(body.priceImpactPct),
    hops: (body.routePlan || []).length,
    venues: [...new Set((body.routePlan || []).map((r) => r.swapInfo && r.swapInfo.label).filter(Boolean))],
    slot: body.contextSlot || null,
  };
}
