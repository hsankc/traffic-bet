# RT2: finish the Turkish README (RT1 follow-up)

RT1 left `README.tr.md` half in English. Redo it from `README.md` so that **every human-readable sentence is Turkish**.

Problems to fix (examples, not a complete list):
- Mixed sentences such as "**Crossline** is a live prediction game on Solana. Gerçek bir ..." and the whole "Kısaca" list are still English.
- Table cells (Links, Architecture "What it does", Accounts, Instructions, Business model, Tech stack "Role"), the roadmap phase headings ("### Phase 1: always on (first month)") and every checklist item, the payout explanation, trust model, vehicle counting, operating notes, `<details>` summaries, image `alt` texts and `<sub>` captions must all be Turkish.

Keep exactly as they are: code blocks and commands, file paths, instruction / account / event / error / field names in backticks, program IDs and addresses, camera ids and names, URLs, badge image URLs, image paths, licence names, author names, Mermaid syntax and node ids. In Mermaid, translate only the quoted labels, notes and transition texts.

Anchors: keep every in-page link pointing at the English slugs (`#how-a-round-works`, `#the-smart-contract`, `#links`, `#roadmap`, `#live-count-feed-and-tunnel`, ...). Directly above each Turkish heading that one of those links targets, put an HTML anchor on its own line with that English slug, e.g.

```html
<a id="how-a-round-works"></a>
## Bir tur nasıl çalışır
```

so the links work even though the heading text is Turkish.

Terms: Alt / Aralık / Üst for Under / Range / Over, "tur" for round, "kanıt" for proof and evidence, "kamera sahibi" for host, "itiraz süresi" for challenge window, "emanet kasası" for escrow, "hazine" for treasury, "akıllı sözleşme (program)" for the program, "test SOL". Natural, plain Turkish; judges will read it.

Change only `README.tr.md` (and append to `collab/HANDOFF.md`).

Acceptance: no English prose sentence remains outside code, names and links; same section, table, image and Mermaid counts as `README.md`; every `](#...)` and `href="#..."` target exists as an `id` or heading anchor in the file.
