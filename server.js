// Exitwise server: static UI + JSON API. Node 20+, no framework.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { planPosition } from "./src/plan.js";
import { auditWallet } from "./src/audit.js";
import { callLog } from "./src/cg.js";
import { jupLog } from "./src/jup.js";

const PORT = Number(process.env.PORT || 8788);
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  try {
    if (u.pathname === "/api/plan") {
      const mint = (u.searchParams.get("mint") || "").trim();
      const sizeUsd = Number(u.searchParams.get("size") || 1000);
      const budgetPct = Number(u.searchParams.get("budget") || 2);
      if (!B58.test(mint)) return send(res, 400, { error: "Enter a Solana token mint address" });
      if (!(sizeUsd >= 10 && sizeUsd <= 1000000)) return send(res, 400, { error: "Size must be between $10 and $1,000,000" });
      if (!(budgetPct > 0 && budgetPct <= 50)) return send(res, 400, { error: "Budget must be between 0 and 50%" });
      return send(res, 200, await planPosition({ mint, sizeUsd, budgetPct }));
    }
    if (u.pathname === "/api/audit") {
      const wallet = (u.searchParams.get("wallet") || "").trim();
      if (!B58.test(wallet)) return send(res, 400, { error: "Enter a Solana wallet address" });
      return send(res, 200, await auditWallet({ wallet }));
    }
    if (u.pathname === "/api/health") {
      return send(res, 200, { ok: true, coingeckoCalls: callLog.length, lastCoingecko: callLog.slice(-5), jupiterQuotes: jupLog.length });
    }
    const file = u.pathname === "/" ? "/index.html" : u.pathname;
    if (file.includes("..")) return send(res, 400, { error: "bad path" });
    const body = await readFile(join(process.cwd(), "public", file));
    res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch (e) {
    if (e.code === "ENOENT") return send(res, 404, { error: "not found" });
    console.error("[exitwise]", e.message);
    send(res, 502, { error: e.message });
  }
}).listen(PORT, () => console.log("Exitwise on http://localhost:" + PORT));
