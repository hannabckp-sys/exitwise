# BUILDLOG: Exitwise

Hanna's 2nd Long Tail project (Trading & Financial Markets track). Times in UTC unless noted. All numbers are copied from real runs; they are snapshots and will differ when you run it.

## 2026-12-13: rules check
- Listing FAQ: "Can I enter more than one track? Yes, with a different project in each." Eligibility: "One project, one track." So a second, separate project in a different track is allowed. GameScope is in AI Agents; Exitwise goes in Trading & Financial Markets.
- Trading track lens: "are the numbers right, and is the risk handled?" That shaped the idea: measure the cost of getting out, not just the price.

## 2026-12-13 ~18:05: first calls
- CoinGecko `/onchain/networks/solana/tokens/JUP/pools`: 200 in 305 ms, 20 pools. Top pool JUP/SOL on Meteora.
- First Jupiter quote failed: `400 TOKEN_NOT_TRADABLE`. Cause: I had a typo in the USDC mint. With the right mint (EPjFWdd5…Dt1v) the quote came back 200 in ~96 ms.
- Jupiter's `priceImpactPct` came back as "0" for a $1,000 USDC→JUP buy, so I stopped relying on it alone and measure cost against the CoinGecko price instead.
- Solana RPC `getAccountInfo` on the JUP mint: 6 decimals, mint authority null, freeze authority null. CoinGecko token info agrees ("no" / "no").

## First planner run (JUP, $2,500, 1% budget), 18:09
- Round trip at $2,500: 0.19%. At $100K: 2.21%.
- Largest size inside 1%: $43,750 (bisected between $25K and $50K with 5 extra quote pairs).
- 24h volume per CoinGecko: ~$2.96M. Top pool holds 44.78% of reserves across 20 listed pools.
- Last 300 trades in the top pool covered 602 minutes; 77.29% of that USD flow was sells.
- Median daily high–low range over 30 candles: 9.27%; worst day close to close: −17.91%.
- Whole report: ~9.5 s, almost all of it waiting on ~22 rate-limited Jupiter quotes.
- Small surprise: at small sizes the exit "haircut" is slightly negative (−0.19% at $100). The aggregated route beat CoinGecko's single top-pool price for a moment. I show it as-is and explain it under the table instead of hiding it.

## Wallet audit
- Bug: `getTokenAccountsByOwner` returned "Invalid params: String is the wrong size". I had the Token-2022 program ID wrong. Fixed to TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb.
- Test wallet AVPKzX…qHg5 (a large public wallet from CoinGecko's WIF top-holder list): 105 holdings, 46 with no CoinGecko price (shown as missing, not $0).
  - Paper value of the 12 quoted holdings: $32.56M. One-swap exit value: $19.62M. Haircut 39.72%.
  - SOL kept 96.8% (3.23% haircut). BONK: $2.46M on paper, $85.6K in one swap (96.52% haircut). WIF: $2.62M → $1.00M (61.88%).
  - GRASS: "No routes found" from Jupiter. Shown as no route, not as $0.
  - Built in ~4.8–6.3 s.
- Second wallet CMivUn…HYK: 50 holdings, 21 unpriced, $15.07M paper (quoted) vs $3.16M exit, 79.06% haircut.
- Where Jupiter does report impact on big sells, it is close to my measured haircut (WIF 61.97% reported vs 61.88% measured), so for large sizes the two agree; at small sizes Jupiter often reports ~0.

## UI bug
- The first headless screenshot run timed out: the form did nothing. The page loaded app.js (200) but `onsubmit` was null. Cause: my HTML had `<\/script>` (an escaped tag) so the script element never closed. Fixed, re-ran, all three flows rendered.

## Smoke test (npm run smoke), ~18:16
```
JUP JUP price 0.2010170042 vol24 2913117 rt@1k 0.17 rt@10k 0.43 rt@100k 2.22 max@1% 43750 bisected jupImpact@1k 0.08/0.09 mintAuth none ms 8612
WIF $WIF price 0.1137294944 vol24 170579 rt@1k 0.63 rt@10k 1.64 rt@100k 11.21 max@1% 4500 bisected jupImpact@1k 0.38/0.26 mintAuth none ms 8773
BONK Bonk price 0.000001882732659 vol24 153798 rt@1k 0.22 rt@10k 1.02 rt@100k 8.31 max@1% 9375 bisected jupImpact@1k 0.07/0.14 mintAuth none ms 8561
PYTH PYTH price 0.04128224024 vol24 194148 rt@1k 0.67 rt@10k 1.8 rt@100k 15.76 max@1% 4125 bisected jupImpact@1k 0.36/0.3 mintAuth none ms 8746
PENGU PENGU price 0.003248221431 vol24 509305 rt@1k 0.14 rt@10k 0.56 rt@100k 7.27 max@1% 30469 bisected jupImpact@1k 0/0.16 mintAuth none ms 9078
rejects 111111 -> Not an SPL mint on Solana mainnet (checked via RPC)
rejects EPjFWd -> USDC is the quote currency; pick another token
audit 50 holdings, 21 unpriced, paper(quoted) 15073482 exit 3155662 haircut 79.06% noRoute 2 ms 4361
CoinGecko calls 32 non-200 2 median ms 190 | Jupiter quotes 132 non-200 2
```
- Reading it: at $10K, WIF costs 1.64% round trip and BONK 1.02%, while JUP is 0.43%. At $100K, PYTH is 15.76% and WIF 11.21%. WIF's 24h volume on CoinGecko was only ~$171K, so a $10K position was ~5.9% of a day's volume.
- Bad input is rejected: the System Program address fails the RPC mint check; USDC is refused as the quote currency.
- The 2 non-200 Jupiter responses were "No routes found" / "not tradable" on wallet holdings; the 2 non-200 CoinGecko calls were optional lookups and the report showed those fields as missing.

## Security
- API key only in `.env` (gitignored). The code reads it from `process.env` and logs only endpoint paths, status and timing. `.env.example` has a placeholder.


## 2026-12-14 07:47 UTC (16:47 KST): Post 2 video runs
- JUP $10K round trip 0.40%, largest inside 1% $43.0K. WIF $10K 1.65%, largest inside 1% $4.3K. WIF 24h volume $132.2K, so $10K was 7.56% of a day.
- The Dec 13 finding (tiny sells beating the CoinGecko price) did not repeat. Instead JUP buy quotes came in below the CoinGecko price at 5 of 7 sizes (entry premium -0.71% at $100).

## 2026-12-14: chart fix
- The exit curve's last x-axis label ("$100K") was clipped. Fixed by anchoring the first and last labels inward (commit 4eaee8c).

## 2026-12-14 20:51 UTC (Dec 15 05:51 KST): final demo runs for Post 3
- Plan, JUP $10K, 1% limit: round trip 0.40%, inside. Largest size inside 1%: $46.9K. 24h volume $1.77M. Report 8.6 s.
- Plan, WIF $10K, 1% limit: round trip 1.68%, over. Largest size inside 1%: $4.3K. 24h volume $211.6K ($10K = 4.73%). Report 9.2 s.
- JUP $100 entry premium -0.14% (buy quote slightly below the CoinGecko price).
- Token checks for WIF: mint authority renounced, freeze none (Solana RPC); CoinGecko says no / no. They agree.
- Wallet audit AVPKzX…qHg5: 105 holdings, 43 with no CoinGecko price. Quoted holdings $31.56M on paper vs $19.08M in one swap (39.55%). BONK $2.40M on paper, $83.9K in one swap (96.50%). GRASS: "No routes found". Built in 4.7 s.
- Final smoke test:
```
JUP JUP price 0.1919203761 vol24 1765375 rt@1k 0.15 rt@10k 0.39 rt@100k 2.12 max@1% 46875 bisected jupImpact@1k 0.09/0.06 mintAuth none ms 8782
WIF $WIF price 0.108504098 vol24 211586 rt@1k 0.62 rt@10k 1.68 rt@100k 11.53 max@1% 4375 bisected jupImpact@1k 0.04/0.59 mintAuth none ms 8867
BONK Bonk price 0.000001838400786 vol24 207580 rt@1k 0.24 rt@10k 1.02 rt@100k 8.83 max@1% 9688 bisected jupImpact@1k 0.04/0.2 mintAuth none ms 8626
PYTH PYTH price 0.04062220384 vol24 267800 rt@1k 0.63 rt@10k 1.84 rt@100k 15.72 max@1% 4000 bisected jupImpact@1k 0.53/0.1 mintAuth none ms 8807
PENGU PENGU price 0.003061488346 vol24 465632 rt@1k 0.12 rt@10k 0.56 rt@100k 8.1 max@1% 30469 bisected jupImpact@1k 0/0.13 mintAuth none ms 8885
rejects 111111 -> Not an SPL mint on Solana mainnet (checked via RPC)
rejects EPjFWd -> USDC is the quote currency; pick another token
audit 105 holdings, 43 unpriced, paper(quoted) 31550750 exit 19063694 haircut 39.58% noRoute 1 ms 5136
CoinGecko calls 36 non-200 2 median ms 212 | Jupiter quotes 132 non-200 1
```
- Reading it: at $10K the smoke test shows JUP 0.39% and WIF 1.68%; the UI run minutes later showed JUP 0.40%. At $100K, PYTH costs 15.72%. 36 CoinGecko calls (2 non-200 on optional lookups), 132 Jupiter quotes (1 non-200, no route), median CoinGecko response 212 ms.
- README screenshots refreshed from these runs.
