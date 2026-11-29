# RT1: Turkish README from the new English README

Goal: replace `README.tr.md` with a full Turkish translation of the current `README.md`.

Rules
- Translate every section, table, list, `<details>` block and caption. Keep the same order, headings levels, HTML, image paths, badges, links, code blocks, Mermaid diagrams, account addresses and numbers exactly as they are.
- Do not translate: code, commands, file paths, instruction / account / event / error names, program IDs, camera ids and names, URLs, licence names, Wikimedia author names.
- Mermaid diagrams: translate only the human-readable labels inside quotes and notes; keep node ids, arrows and syntax unchanged so they still render on GitHub. Pie chart labels may be translated.
- Language switch at the top: `<a href="README.md">English</a>` instead of the `Türkçe` link. Section anchors in the Contents list and in-page links must match the Turkish headings as GitHub generates them (lowercase, spaces to `-`, punctuation removed, Turkish letters kept).
- Plain, natural Turkish for judges. Terms already used in the app: Alt / Aralık / Üst for Under / Range / Over, "tur" for round, "kanıt" for proof/evidence, "kamera sahibi" for host, "itiraz süresi" for challenge window, "kasa" for escrow / treasury, "test SOL".
- Change no other file.

Acceptance
- `README.tr.md` has the same number of `##` sections, tables, images and Mermaid blocks as `README.md`.
- Append a short entry to `collab/HANDOFF.md`.
