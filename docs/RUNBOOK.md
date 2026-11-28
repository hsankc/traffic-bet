# Crossline runbook (devnet)

How to check, restart and stop the live show. **DEMO: devnet and test SOL only.** Run everything from the repo root (`C:\Users\hasan\traffic-bet`), in Git Bash or PowerShell (`npm.cmd` if script signing blocks `npm`).

## What runs

| Process | Command | Log | What it does |
| --- | --- | --- | --- |
| Live show (oracle) | `CLUSTER=devnet npm -w oracle run live:video -- --publish --tunnel ssh` | `C:\Users\hasan\crossline-logs\oracle.log` | Opens a round every ~54 s on a random Louisiana camera, counts, settles, archives evidence on the `evidence` branch, serves the count feed on `127.0.0.1:8787`, runs the tunnel and publishes `live/endpoint.json`. |
| Replay show (oracle) | `CLUSTER=devnet npm -w oracle run replay:show` | Foreground terminal | DEMO pre-recorded footage and an offline count replayed on the local SSE feed. |
| Tunnel | started by the oracle (`ssh … nokey@localhost.run`, or `cloudflared` with `--tunnel cloudflared`) | same log (`tunnel up: …`) | Exposes only the read-only count feed port. |
| Bots | `CLUSTER=devnet npm -w oracle run bots` | `C:\Users\hasan\crossline-logs\bots.log` | Three test wallets bet small random amounts on Under/Range/Over and claim afterwards, so pools are never empty. They top up from the operator wallet. |

Start each in the background (Git Bash):

```sh
mkdir -p /c/Users/hasan/crossline-logs
(CLUSTER=devnet nohup npm -w oracle run live:video -- --publish --tunnel ssh > /c/Users/hasan/crossline-logs/oracle.log 2>&1 &)
(CLUSTER=devnet nohup npm -w oracle run bots > /c/Users/hasan/crossline-logs/bots.log 2>&1 &)
```

For replay mode, stop the live oracle and run `CLUSTER=devnet npm -w oracle run setup -- --live-video-only`. Use full devnet setup to include the legacy cameras with their original hosts. Check local inputs with `npm -w oracle run replay:show -- --dry`, then start the replay command in the table. Use `-- --rounds N` to finish after N rounds, or press **Ctrl+C** after settlement. If interrupted mid-round, have the admin void it or call `expire_round` after its deadline before restarting.

## Is it healthy?

1. **Rounds advance.** `tail -n 20 /c/Users/hasan/crossline-logs/oracle.log` should show `round N open on …` then `round N settled: X vehicles -> Under|Range|Over` about every 54 seconds. An occasional `round voided and refunded (incomplete capture …)` is normal (a stalled stream: everyone is refunded). Many in a row means the streams are down.
2. **Bots bet.** `tail bots.log` shows `bet … SOL on … in round N` and `claimed round N`. `bots tick failed: HTTP error (429)` is the public RPC rate limit and is retried on the next tick.
3. **Tunnel.** The oracle log has `tunnel up: https://<id>.app.lhr.life`. Check: `curl https://<id>.app.lhr.life/state` returns JSON with the latest `round`. `live/endpoint.json` on the `evidence` branch must contain the same address:
   `git fetch origin evidence && git show origin/evidence:live/endpoint.json`
4. **Archive.** `git show origin/evidence --stat | head` shows recent `live round N: X vehicles (DEMO)` commits; `live/<round id>.json` is the evidence for each settled round.
5. **Site.** <https://hsankc.github.io/traffic-bet/> → Live shows the camera, the question, the countdown and the round; Rounds lists settled rounds with hashes.
6. **Chain.** `solana program show DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D --url devnet` and the [Explorer page](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet). Operator balance: `solana balance --url devnet` (needs a few SOL; each round costs rent for the Round account, a bet account per bettor and fees; rent is not returned for rounds).

## Restart

Stop the oracle (it also stops its tunnel) and start it again. On start it voids any open round left from before (`stale round …`), re-clears and re-publishes the tunnel address.

PowerShell, stop the oracle, bots and tunnel started from this repo:

```powershell
Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'live-video|bots') -or ($_.Name -in 'ssh.exe','cloudflared.exe') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

Then run the two start commands above. Restart the bots after the oracle if you restarted both; the bots also claim any leftover bets from earlier runs.

## Stop

Run the PowerShell command above. Open rounds are voided by the next oracle start; or anyone can call `expire_round` after the settle deadline (10 minutes). Stakes are never stuck: every bettor can claim a refund on a void round.

## Common problems

| Symptom | Likely cause and fix |
| --- | --- |
| `HTTP error (429): Too Many Requests` in logs | The public devnet RPC rate limit. The oracle and bots retry. Set `RPC_URL` to another devnet RPC for both processes if it is constant. |
| Rounds keep voiding with `only N frames` / `first frame at … s` | The HLS stream of that camera is stalling. The oracle puts the camera on a cool-down and rotates on. Check the stream: `node_modules/ffmpeg-static/ffmpeg.exe -t 5 -i <hlsUrl> -f null -`. |
| `tunnel up` never appears | `--tunnel ssh` needs outbound port 22 to `localhost.run`; `--tunnel cloudflared` needs outbound port 7844 (blocked on some networks). The site then hides the live number and shows the result from the chain. |
| Site shows no live count but rounds run | `live/endpoint.json` is stale or missing. Restart the oracle with `--tunnel`. `raw.githubusercontent.com` caches for a few minutes. |
| `run devnet setup … to register and approve this camera` | `CLUSTER=devnet npm -w oracle run setup -- --live-video-only` (idempotent). |
| `archive push failed` | The evidence worktree (`.evidence-worktree/`, git-ignored) could not push; it retries on the next round. If it is corrupt, delete the folder; the oracle recreates it from `origin/evidence`. |
| Bots out of SOL | They top up from the operator wallet when low. If the operator wallet is low on SOL, request devnet SOL from <https://faucet.solana.com/>. |
| Need to upgrade the program | `anchor build`, `npx tsx oracle/src/upload-buffer.ts`, then `solana program deploy --buffer keys/deploy-buffer.json --program-id target/deploy/traffic_bet-keypair.json --url devnet --use-rpc`; verify with `solana program dump` and a SHA-256 comparison with `target/deploy/traffic_bet.so`. Regenerate the client with `npm run client:gen`. Old rounds of a different account layout are skipped by the web app. |

## Safety notes

- Never commit anything from `keys/` or `target/`; both are git-ignored. No mainnet, no real money.
- The tunnel exposes only the oracle's read-only SSE port; stopping the oracle closes it.
- The demo-clip mode (`npm -w oracle start`) and the **Replays** page work without any live stream and are the fallback if the live cameras are down.
