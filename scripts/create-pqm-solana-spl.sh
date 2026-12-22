#!/usr/bin/env bash
# Create the PQM SPL mint on Solana. Requires solana and spl-token CLIs.
# Usage: ./scripts/create-pqm-solana-spl.sh [supply]
set -euo pipefail

SUPPLY="${1:-0}"
RPC_URL="${SOLANA_RPC_URL:-https://api.mainnet-beta.solana.com}"

solana config set --url "$RPC_URL" >/dev/null
echo "Deployer: $(solana address)"
echo "Creating PQM mint with 0 decimals..."
MINT="$(spl-token create-token --decimals 0 | awk '/Creating token/ { print $3 }')"
if [[ -z "$MINT" ]]; then
  echo "Could not read the new mint address from spl-token output." >&2
  exit 1
fi
echo "PQM mint: $MINT"
spl-token create-account "$MINT"
if [[ "$SUPPLY" != "0" ]]; then
  spl-token mint "$MINT" "$SUPPLY"
fi
spl-token supply "$MINT"
echo
echo "Paste this mint into Admin Panel -> Token PQM -> Solana SPL PQM mint:"
echo "$MINT"
