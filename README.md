# Pawnky

Paste a coin on Ink and see what it would really fetch.

It's a static site: no server, no database, no API keys. The browser talks straight to Ink's public RPC.

## What's here

| Page | What it does |
|---|---|
| Counter | Buys $25 of a coin on a simulated copy of Ink, sells it back, prices your whole holding and prints a receipt |
| Coin page | Report card, shareable receipt picture, and a real swap from your own wallet |
| Pockets | A wallet's paper value against its real value, plus its history as a comic strip |
| Play money | $10,000 of practice money each week, filled at real pool prices. Saved in the browser |
| Window | Live artwork drawn from trades on Ink. Past days are redrawn from chain history |

## Run it

    npm install
    npm run dev      # serves public/
    npm test
    npm run tokens   # refresh the coin list from recent trades, worth doing weekly

## Put it online

Upload `public/` to any static host. On Cloudflare Pages: no build command, output directory `public`. `_headers` sets the security policy there; `vercel.json` does the same on Vercel, so change both together.

## Coming soon page

`LAUNCHED` in `scripts/build-site.sh` decides what the public address shows: `yes` for the full site, `no` for `coming-soon/`. Publish to production after changing it.

## Logo

In `public/brand/`: the classic pawnbroker's three balls, with the middle one as a drop of ink. `logo.svg` for light backgrounds, `logo-on-dark.svg` for dark ones, `profile-800.png` for social profiles.

## Good to know

- Prices come from Uniswap V2, V3 and V4 only. Coins that mostly trade elsewhere are marked "Can't say" instead of being graded.
- "Would really fetch" is the best sale into ETH or straight into a dollar coin, before network gas. The live swap only does ETH.
- `npm run tokens` also maps the best path from ETH to each currency. Old paths mean worse quotes, so keep it fresh.
- Swaps are rehearsed from the visitor's address before their wallet opens. Approvals are for the exact amount. V2-only coins can be checked but not swapped.
- `public/vendor/viem.js` is built by `npm run vendor`. Fonts are Bowlby One, Archivo and Spline Sans Mono, all under the Open Font License.
