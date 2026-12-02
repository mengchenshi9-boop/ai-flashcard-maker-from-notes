# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-11-29 · Maker chose build: On /, the lecture-audio-to-deck tool enforces the visitor's "Longest recording to accept" on every recording before transcription starts, including the site's o — why: QA run run_9d8692f5-bc0-infra-qa blocked on exactly one frontend finding: the audio tool ran a 2:41 shipped example in full with the limit set to 1 minute, while the same guard correctly refuses the platform's 136.7 s fixture. The defect is (from run_9d8692f5-bc0-infra-qa)
- 2026-11-29 · Maker chose build: On /, from the deck the visitor sees: (1) anchors tell the truth — fix notes-cleanup/textLines so a multi-paragraph paste keeps one SourceLine per source line; — why: QA run run_21f28fe3-034-infra-qa blocked on 4 findings that all route to frontend in one batch, with root causes already located: the paste path collapses input to one SourceLine numbered 1 (notes-cleanup → textLines), so every anchor reads (from run_21f28fe3-034-infra-qa)
- 2026-11-28 · Maker chose build: On /, from the deck the visitor sees: pressing "Download Anki deck (.apkg)" saves a real .apkg file in both Chromium and WebKit (CSV already works); both tools — why: QA run run_f11ddefa-eac-infra-qa blocked on 8 findings that all route to frontend in one batch: the headline Anki .apkg export fails inside the in-browser sql.js init/build (serving is fine), both tools lack the D17-required marked/credited (from run_f11ddefa-eac-infra-qa)
- 2026-11-28 · 首屏的尺寸预算已写死在 DESIGN.md 第 10 节：桌面结果态 871/900px（舞台内边距 28、页头 60、h1 一行 58px、导语三行、上传区 76、文本框 58、结果面板 256），手机主按钮顶边约 384px（中线 422）；要再高先削舞台内边距，再削上传区，最后削卡组预览张数，导出按钮不许动。 — why: 首屏从未做像素实测（site_browser_busy 未结项），这套数是唯一的闭合依据；任何一处"顺手放大"都会把主按钮或结果压到 1440×900 与 390×844 首屏之外。 (from run_77260a4c-bc0-design)
- 2026-11-28 · 设计方向定为 Marker and ink：整幅 #2447E0 墨蓝舞台 + 白卡 + #E4F27A 荧光划痕标出每张卡的原文出处；底色 #F1F4EC、墨 #0E1A3C；标题 Schibsted Grotesk、正文 Instrument Sans。 — why: 配色不是行业习惯色，而是取自冻结文案自带的 /images/notes-hero.png（蓝笔 + 浅绿便利贴），荧光划痕就是产品差异点（每卡带原文锚点）的视觉形态；换色换图前先看这条，否则整站会退回 SaaS 模板。 (from run_77260a4c-bc0-design)

## Open issues
- 2026-11-29 · The audio tool's duration limit must be enforced by one shared pre-start check that measures the real duration from the file itself (Audio metadata or decodeAudioData) on every input path — file picker, drag-drop and the — why: QA found the 2:41 Gettysburg example transcribed in full with the limit at 1 minute because the example path bypassed the measurement, while the same guard correctly refused the 136.7 s fixture (run_9d8692f5-bc0-infra-qa); two earlier rounds patched the messag (from run_9d8692f5-bc0-infra-qa)

## Lessons
- 2026-11-29 · QA's deterministic probe compares every page's copy against the plan's fact sheet for uploads: the fact-sheet value is "files go to a server only on the paid tier (AI generation reads text in the cloud); the free convert — why: The probe holds the version on any page that states the other value; a later copy edit on any page can reintroduce the "never leaves the browser" phrasing and fail the same check. (from run_cb23a251-756)
- 2026-11-29 · Comparison-table rows in content/*.json carry a "label" field plus cells aligned 1:1 with table.columns (one cell per column) — never the label as cells[0]; the facts checker zips columns↔cells by index, and PricingPage  — why: QA's deterministic facts check twice misread the pricing comparison table (label landing in the Free column, then "Not included" under Pro) because the renderer shifted values with cells.slice(1); fixed 2026-11-29 by moving labels to row.label in content/prici (from run_e637b71c-bc5)
- 2026-11-28 · At 390px the home's h1 is 24–30px, the lede 15px/1.55 capped at 46ch, the tool padding 14px and the notes well 56px tall, so the one primary button still lands in the upper half of the first screen; the "See plans and pr — why: Measured estimate from the draft's own CSS: at the earlier sizes (h1 up to 34px, lede 16px, well textarea 64px) the primary button's top fell at roughly 497px on a 844px-tall phone screen, past the mid-line the QA lane measures for "first action in the upper h (from run_605920e7-d6f-design)
- 2026-11-28 · The home draft's first screen is a first-screen proof, not the whole page: it sets the frozen h1 plus one condensed lede sentence that is exactly design_system.brand_voice.lede; the full frozen opening paragraph and ever — why: The frozen home copy's opening paragraph is ~75 words and would push the tool below the fold at 390px; the doc, the draft and brand_voice.lede now agree word for word, so a later run does not "fix" the draft by pasting the whole paragraph onto the first screen (from run_605920e7-d6f-design)
- 2026-11-28 · The not-ready primary button uses #5B4A1A fill, 2px #8A7A34 edge and a cream #FBF3EC label — never the lighter #8A7A34 fill with #F1E6C4 ink. — why: The lighter pairing measured 3.43:1 for its label, below the 4.5:1 the build check measures; the darker fill reads 7.8:1 and its edge still stands 3.3:1 on the card, so the control stays visibly a control while looking not ready. (from run_605920e7-d6f-design)
