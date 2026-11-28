# Crossline demo video script

Target runtime is 2:30. Record at 1920×1080 with browser zoom at 100%. Record during daylight in Louisiana (Central Time) so traffic is visible to the detector and vehicles can be counted. Use the actual counts and outcomes from the recorded round.

| Time | On screen | English voiceover |
| --- | --- | --- |
| 0:00–0:12 | Load the landing page with the racing-car logo intro. Hold on the hero and the DEMO devnet label, then open **Live**. | “Crossline is a Solana devnet demo. Players use test SOL to predict how many vehicles will cross a counting line on a live traffic camera.” |
| 0:12–0:24 | Cut to the start of betting on a Louisiana DOTD camera. Show the location and attribution, **How many vehicles?**, the **Closes in** countdown ring, the angled gold counting line, and the three outcome cards. Note the round ID for the proof shot. | “There’s one round at a time, on a randomly selected Louisiana camera. Under means below the posted range, Range includes both endpoints, and Over means above it.” |
| 0:24–0:34 | Select **Range**, choose a small test-SOL stake, and click **Bet Range**. Show the approval in the already-connected Phantom wallet on devnet. Return to the game and show the recorded bet. | “I’ll choose Range and approve the bet in Phantom on devnet. The program records the bet and holds the stake in the round account.” |
| 0:34–1:04 | Let the betting timer reach zero. Keep the gold line and the **Counting** ring visible as traffic crosses and the live count changes. | “Betting has closed. For the next 30 seconds the oracle samples the live video, tracks vehicles, and counts crossings of this camera’s gold line.” |
| 1:04–1:08 | Hold on the result banner as it shows the actual count and winning outcome. | “The oracle submits the final count and evidence hash. The program uses that count to determine the winning outcome.” |
| 1:08–1:20 | Keep the camera change in the recording. Show the world-map transition and the next Louisiana camera as the next round opens. | “The next round opens on a different camera.” |
| 1:20–1:50 | Open **Rounds**, select the recorded round, and show **Round proof**. Point to the source commitment, evidence SHA-256, and vehicle-count comparison. Show the round’s devnet Explorer link. | “The source commitment fixes the camera and betting cutoff before bets open. The browser hashes the published evidence and recounts its detection boxes using the same counting rules. We can compare both with the round on Solana.” |
| 1:50–2:08 | Open **Host a camera**. Show the registration form, fee share, and host restriction. | “A host registers a camera for admin approval. When a round collects a fee, the host gets 50 percent of that fee. The program blocks the host wallet from betting on its own camera.” |
| 2:08–2:22 | Return to the landing page and show **Why Solana**. | “Fast confirmations help bets make the short cutoff, and low transaction fees make small stakes practical. The program holds the stakes and enforces the payout and refund rules.” |
| 2:22–2:30 | End on links to the [live app](https://hsankc.github.io/traffic-bet/), [repository](https://github.com/hsankc/traffic-bet), and [devnet program in Solana Explorer](https://explorer.solana.com/address/DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D?cluster=devnet). Keep the DEMO label visible. | “Crossline runs on Solana devnet with test SOL only. The app, source code, and program are linked here.” |

## Pre-recording checklist

- Follow the start and health checks in the [devnet runbook](RUNBOOK.md). From the repo root, use separate Git Bash terminals if the oracle and bots need starting. The oracle starts the localhost.run SSH tunnel.

  ```sh
  CLUSTER=devnet npm -w oracle run live:video -- --publish --tunnel ssh
  CLUSTER=devnet npm -w oracle run bots
  ```

- Confirm the oracle opens and settles rounds, the bots place bets, and the tunnel URL in the oracle log matches the URL published to the evidence branch. Check that the live count changes during a counting window.
- Set Phantom to devnet, fund a wallet other than the host wallet with test SOL, and connect it before filming the bet. Start the bet shot as a new round opens and approve before the countdown reaches zero.
- Rehearse the camera overlay, countdown, wallet approval, result banner, and world-map transition. Capture counting, result, and transition in one continuous take so the short banner stays in the edit.
- Confirm the recorded round’s evidence has reached the public archive before filming its proof. Use the on-screen comparisons and the round’s Explorer link. If the camera or capture fails, record a fresh live round.
- Use the dark theme and English labels. Clear unrelated tabs, notifications, and personal information. Keep the final edit under three minutes.
