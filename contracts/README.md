# PQM on Solana

The marketplace token **PQM** is tracked on Solana. The token will be available to purchase soon. After the mint exists, paste the address into Admin Panel -> Token PQM.

## Solana SPL

Follow `scripts/create-pqm-solana-spl.md` or run `scripts/create-pqm-solana-spl.sh`.

Paste the mint address into **Solana SPL PQM mint** (`PQM_SOLANA_MINT`).

## How balances are counted

A customer's total PQM is:

**internal marketplace PQM + Solana SPL balance**

`100,000 PQM` is the minimum to qualify as a holder and appear on the public leaderboard.
