#!/usr/bin/env bash
# Deploys the program to devnet through a resumable buffer. The public devnet
# RPC rate-limits large uploads (HTTP 429); each retry re-sends only the
# chunks that are not in the buffer yet.
# Usage: bash scripts/deploy-devnet.sh   (needs solana CLI and ~2.2 SOL)
set -u -o pipefail
cd "$(dirname "$0")/.."
URL="${RPC_URL:-https://api.devnet.solana.com}"
BUFFER=keys/deploy-buffer.json
PROGRAM_KP=target/deploy/traffic_bet-keypair.json
mkdir -p keys
[ -f "$BUFFER" ] || solana-keygen new --no-bip39-passphrase --silent -o "$BUFFER" > /dev/null

for attempt in $(seq 1 "${ATTEMPTS:-25}"); do
  echo "== attempt $attempt $(date +%H:%M:%S)"
  if solana program write-buffer target/deploy/traffic_bet.so --buffer "$BUFFER" --url "$URL" \
      --with-compute-unit-price 20000 --max-sign-attempts 20 2>&1 | tail -2; then
    if solana program deploy --buffer "$BUFFER" --program-id "$PROGRAM_KP" --url "$URL" \
        --with-compute-unit-price 20000 2>&1 | tail -2; then
      solana program show "$(solana-keygen pubkey "$PROGRAM_KP")" --url "$URL" | head -6
      echo "DEPLOYED"
      exit 0
    fi
  fi
  sleep "${WAIT:-90}"
done
echo "gave up"
exit 1
