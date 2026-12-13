// Solana mainnet JSON-RPC reads: mint accounts and wallet token balances.
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const WSOL = "So11111111111111111111111111111111111111112";

async function call(method, params) {
  let res;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
  }
  const j = await res.json();
  if (j.error) throw new Error("RPC " + method + ": " + j.error.message);
  return j.result;
}

export async function mintInfo(mint) {
  const r = await call("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
  const v = r && r.value;
  if (!v) return null;
  const parsed = v.data && v.data.parsed;
  if (!parsed || parsed.type !== "mint") return { exists: true, isMint: false, owner: v.owner };
  const i = parsed.info;
  return {
    exists: true, isMint: true, program: v.owner === TOKEN_2022 ? "Token-2022" : "SPL Token",
    decimals: i.decimals, supplyRaw: i.supply, mintAuthority: i.mintAuthority, freezeAuthority: i.freezeAuthority, slot: r.context.slot,
  };
}

export async function walletHoldings(owner) {
  const [sol, a, b] = await Promise.all([
    call("getBalance", [owner]),
    call("getTokenAccountsByOwner", [owner, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed" }]),
    call("getTokenAccountsByOwner", [owner, { programId: TOKEN_2022 }, { encoding: "jsonParsed" }]),
  ]);
  const byMint = new Map();
  for (const acc of [...a.value, ...b.value]) {
    const info = acc.account.data.parsed.info;
    const amt = info.tokenAmount;
    if (amt.amount === "0") continue;
    const prev = byMint.get(info.mint);
    if (prev) { prev.raw = (BigInt(prev.raw) + BigInt(amt.amount)).toString(); prev.ui += Number(amt.uiAmountString); }
    else byMint.set(info.mint, { mint: info.mint, raw: amt.amount, ui: Number(amt.uiAmountString), decimals: amt.decimals, program: acc.account.owner === TOKEN_2022 ? "Token-2022" : "SPL Token" });
  }
  // native SOL: quote it as wrapped SOL, leave 0.01 SOL for fees
  const lamports = sol.value;
  const spendable = Math.max(0, lamports - 10_000_000);
  if (spendable > 0) {
    const prev = byMint.get(WSOL);
    if (prev) { prev.raw = (BigInt(prev.raw) + BigInt(spendable)).toString(); prev.ui += spendable / 1e9; }
    else byMint.set(WSOL, { mint: WSOL, raw: String(spendable), ui: spendable / 1e9, decimals: 9, program: "native SOL", native: true });
  }
  return { slot: sol.context.slot, tokenAccounts: a.value.length + b.value.length, holdings: [...byMint.values()] };
}
