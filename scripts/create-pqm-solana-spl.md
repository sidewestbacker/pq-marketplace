# Create the PQM SPL token on Solana

This creates the marketplace token **PQM** (Post Quantum Market Token) on Solana mainnet. Use whole tokens: `--decimals 0`, so a balance of `100000` means 100,000 PQM.

## Prerequisites

1. Install the Solana CLI and the SPL Token CLI.
2. Fund the deployer wallet with SOL for rent and fees.
3. Set the cluster:

```bash
solana config set --url https://api.mainnet-beta.solana.com
solana address
```

## Create the mint

```bash
spl-token create-token --decimals 0
```

Copy the mint address printed as `Creating token <MINT>`.

## Create the treasury account and mint supply

```bash
spl-token create-account <MINT>
spl-token mint <MINT> 1000000
spl-token supply <MINT>
spl-token accounts
```

Mint only the supply the treasury should hold. Holders receive PQM by transfer:

```bash
spl-token transfer <MINT> <AMOUNT> <RECIPIENT_WALLET>
```

## Optional: fix metadata and revoke mint authority

After the final supply is minted, revoke further minting if the supply should stay fixed:

```bash
spl-token authorize <MINT> mint --disable
```

## Paste the mint into the marketplace

1. Open the administrator panel as verified `@admin`.
2. Open **Token PQM**.
3. Paste the mint address into **Solana SPL PQM mint** (`PQM_SOLANA_MINT`).
4. Save the settings, then use **Refresh balances**.

The marketplace counts each customer's Solana wallet with `getTokenAccountsByOwner` for this mint and adds that amount to the internal PQM ledger.

A helper script with the same commands is in `scripts/create-pqm-solana-spl.sh`.
