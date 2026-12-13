// CoinGecko Pro API client. The key is read from the environment and never logged.
const BASE = "https://pro-api.coingecko.com/api/v3";
const cache = new Map();
export const callLog = [];

export async function cg(path, { ttl = 60000 } = {}) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY missing (copy .env.example to .env)");
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  const t0 = Date.now();
  let res;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(BASE + path, { headers: { "x-cg-pro-api-key": key, accept: "application/json" } });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
  const ms = Date.now() - t0;
  // log the path only (no key, no query secrets)
  callLog.push({ path: path.split("?")[0], status: res.status, ms, at: new Date().toISOString() });
  if (callLog.length > 500) callLog.shift();
  if (!res.ok) {
    const body = await res.text();
    const err = new Error("CoinGecko " + res.status + " on " + path.split("?")[0] + ": " + body.slice(0, 160));
    err.status = res.status;
    throw err;
  }
  const v = await res.json();
  cache.set(path, { t: Date.now(), v });
  return v;
}

export const num = (x) => (x === null || x === undefined || x === "" || Number.isNaN(Number(x)) ? null : Number(x));
