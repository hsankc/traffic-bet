# Crossline demo video

Record during daylight in Louisiana (Central Time). Use the live Solana devnet app and test SOL. Check that the oracle is rotating cameras, the count appears on the live screen, and settled evidence reaches the archive. See [the demo checklist](../docs/DEMO.md) and [the devnet runbook](../docs/RUNBOOK.md).

From the repository root on Windows, with Chrome and the repository dependencies installed, run these in order:

```text
node demo/tts.mjs [--engine windows]
node demo/record.mjs
node demo/build.mjs
```

The brackets indicate an optional flag. Use `node demo/tts.mjs` to try Gemini with `GEMINI_API_KEY` in the environment or the root `.env`. `--voice NAME` changes the Gemini voice from Kore. Without a key, or if the Gemini request fails, the script uses Windows Speech. `node demo/tts.mjs --engine windows` picks Windows Speech directly.

## Record the bet slip

The live app enables the Range and stake buttons when an eligible devnet wallet is connected. For the complete take, start a dedicated Chrome demo session with a local remote-debugging port such as `9222`. Chrome requires a non-default user data directory for remote debugging. Use an existing dedicated demo profile with Phantom, unlock it, and connect a non-host devnet wallet to the site before running:

```powershell
node demo/record.mjs --browser-url http://127.0.0.1:9222
```

The script opens its own tab and relies on the app reconnecting the wallet. It selects **Range** and **+0.05**. No transaction is submitted. Plain `node demo/record.mjs` opens guest Chrome and skips the selection if the controls are disabled.

`--base URL` overrides the GitHub Pages URL. If the site hides U.S. cameras in your browser time zone, use the app's demo country override:

```powershell
node demo/record.mjs --base 'https://hsankc.github.io/traffic-bet/?country=XX'
```

Combine the two recording flags when needed. The recorder uses the same live round for the result and proof shots. If it reports missing live states or unavailable proof comparisons, check the oracle and evidence publication and rerun the recorder.

Narration and intermediate clips are in `demo/out/vo/` and `demo/out/scenes/`. After a successful recording, build `demo/out/crossline-demo.mp4`. The target is about 2:30 at 1920×1080 and 30 fps. The build rejects a cut over 2:55.
