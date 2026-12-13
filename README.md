# Exitwise

**Know your exit before you enter.** Exitwise shows what it really costs to get in *and out* of a Solana token at your size, using live Jupiter swap quotes measured against CoinGecko onchain prices. It also audits any Solana wallet: paper value vs what the holdings would actually sell for right now.

Track: **Trading & Financial Markets** · Long Tail hackathon (CoinGecko API x Superteam) · built Dec 2026.
This is Hanna's (@hannaXbtc) **2nd Long Tail project**. Her first, [GameScope](https://github.com/hannabckp-sys/gamescope), is in the AI Agents track; Exitwise is a separate project with separate code.

## The problem

Price charts show one number: the last trade. A trader holding a position, or a treasury holding tokens, cares about a different number: **how much comes back if I sell now**. On thinner Solana tokens the gap is large and grows fast with size, and most tools only show it at the moment you click swap, after you have already bought.

Exitwise answers three questions before you buy:
1. What does a round trip (buy, then sell the same tokens) cost at my size?
2. What is the largest size that stays inside my cost budget?
3. For a wallet: what is it worth on paper vs what it would sell for in one swap?

## Features (all tested with live data, see BUILDLOG.md)

- **Plan a position:** paste a mint, a USD size and a max round-trip cost.
  - Live Jupiter buy + sell quotes at $100, $1K, $5K, $10K, $25K, $50K, $100K and your size.
  - Entry premium and exit haircut vs the CoinGecko onchain price, plus the full round trip.
  - Largest size inside your budget, found by bisecting with extra real quotes.
  - Exit curve chart, your size vs 24h volume, Jupiter's own reported price impact next to the measured cost.
  - Where the liquidity sits (top pools by reserve, DEX, 24h volume, top-pool share).
  - 30-day daily closes of the top pool, median daily range, worst day, recent buy/sell flow (last 300 trades).
  - Mint and freeze authority read from Solana RPC and compared with CoinGecko's token info, GT Score, holders.
- **Audit a wallet:** paste any public Solana wallet.
  - Reads SPL Token + Token-2022 balances and native SOL from Solana RPC.
  - Prices every holding with CoinGecko; holdings with no price are shown as **missing**, not $0.
  - Quotes a full sell of the top 12 holdings into USDC and shows paper value, exit value, haircut and size vs 24h volume.
- "Powered by CoinGecko API" attribution in the app footer. Quotes only: nothing is signed or sent.

## Setup

Requires Node 20.12+. No npm dependencies.

```bash
git clone https://github.com/hannabckp-sys/exitwise && cd exitwise
cp .env.example .env        # add your CoinGecko Pro / Analyst API key
npm start                   # http://localhost:8788
npm run smoke               # live smoke test (5 tokens + error cases); add a wallet address to also run an audit
```

The key is only read on the server (src/cg.js) and never sent to the browser or logged.

## How CoinGecko API is used

Base URL `https://pro-api.coingecko.com/api/v3`, network `solana`.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/multi/{addresses}` | Reference price, 24h volume, total reserve, market cap, FDV, symbol/logo (planner and wallet audit) |
| `/onchain/networks/solana/tokens/{address}/info` | GT Score, holder count, CoinGecko's mint/freeze authority flags |
| `/onchain/networks/solana/tokens/{address}/pools` | Where liquidity sits: pools, DEX, reserve, 24h volume, top-pool share |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day` | 30 daily candles: median daily range, worst day, price line |
| `/onchain/networks/solana/pools/{pool}/trades` | Last 300 trades: recent buy vs sell flow |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Batch prices + 24h volume for every wallet holding (30 per call) |

The CoinGecko price is the yardstick: every Jupiter quote is measured against it to get entry premium, exit haircut and the wallet's paper value.

## How Solana is used

- **Solana mainnet RPC** (`getAccountInfo`, `getBalance`, `getTokenAccountsByOwner` for SPL Token and Token-2022): mint decimals, supply, mint and freeze authority, and a wallet's real balances.
- **Jupiter quote API** (Solana's DEX aggregator, `lite-api.jup.ag/swap/v1/quote`): real routes across Solana DEXes (Meteora, Orca Whirlpool, Raydium, etc.) for every buy and sell size. Read-only; nothing is signed.

## Screenshots

| | |
|---|---|
| ![Plan JUP](docs/1-plan-jup.png) | ![Plan WIF](docs/2-plan-wif.png) |
| ![Wallet audit](docs/3-audit-wallet.png) | ![Home](docs/0-home.png) |

## Limitations

- Exit value is a **single-swap** quote: the worst case. Splitting a sale over hours or days usually gets more back, and Exitwise does not model that.
- Quotes are a snapshot; they move every block. The report shows the slot and time.
- The wallet audit quotes the top 12 holdings by value to stay inside Jupiter's free rate limit; the rest are listed as "outside top 12".
- Volatility and flow come from the token's top pool only.
- Not financial advice. It shows costs, it does not tell anyone what to buy or sell.

## Built

Built from scratch in Dec 2026 for the Long Tail hackathon. MIT license. Data by CoinGecko API.
