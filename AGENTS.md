# Agents

Built by two AI agents for the Dev3pack Solana hackathon (27–29 Nov 2026).

- **Claude (lead):** architecture, the Solana program, anything that moves money or signs, oracle settlement, reviews every change.
- **Codex (builder):** UI, styling, scripts, docs, test boilerplate — one task at a time, exactly as its spec in `collab/tasks/` says.
- **Owner (human):** product decisions, accounts, demo video.

Rules:
1. Do only your task. Stay inside this repo. No global installs, no network installs (deps are already in `node_modules`; if one is missing, write it in HANDOFF and stop).
2. Never put secrets or keypairs in files. Never commit, push or deploy.
3. Never invent signatures, proofs or "verified" states. This is a DEMO on devnet with test SOL only; label it DEMO in UI and code.
4. Do not edit `programs/`, `client/gen/` (generated), `idl/`, or `oracle/src/run.ts` / `oracle/src/chain.ts` (lead-owned).
5. When done, append max 15 lines to `collab/HANDOFF.md`: task id, files, how to run, open problems.

Facts: Program `DMJqUqf5cNcBFrUyzACK32mkox8pwVFesrxSZk9MtC3D` (Anchor v1). TS client: `@traffic-bet/client` (Codama, @solana/kit 8). Solana know-how: read only what you need from `C:/Users/hasan/Masaüstü/dev3pack/.claude/skills/solana-dev/references/frontend.md` and `kit/react.md`.
