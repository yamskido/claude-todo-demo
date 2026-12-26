# Solenn

A promise no coin can break. Solenn is being built on Ink (chain ID 57073) so a coin can lock its creator fees to a good cause, with public proof of each payment.

## What is here

- `index.html`, `app.js`: seven pages (one per `#name`: home, promise, money, proof, causes, token, guide), its animations and the sample promise (nothing is created on Ink)
- `proof.js`: the address checker, which reads an address's balance from Ink's public RPC and its recent incoming ETH from the Ink explorer
- `style.css`, `mark.svg`: styling and browser icon
- `fonts/`: Figtree, under the SIL Open Font License
- `logo/`: Solenn logo files (`-on-dark` versions are for dark backgrounds)

There is no build step, API key or server. To run it: `python3 -m http.server 8000`, then open http://localhost:8000.

## Not built yet

The locked-giving contract, listed causes, receipts and trading. The site says so.
