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
- 2026-11-28 · 首屏的尺寸预算已写死在 DESIGN.md 第 10 节：桌面结果态 871/900px（舞台内边距 28、页头 60、h1 一行 58px、导语三行、上传区 76、文本框 58、结果面板 256），手机主按钮顶边约 384px（中线 422）；要再高先削舞台内边距，再削上传区，最后削卡组预览张数，导出按钮不许动。 — why: 首屏从未做像素实测（site_browser_busy 未结项），这套数是唯一的闭合依据；任何一处"顺手放大"都会把主按钮或结果压到 1440×900 与 390×844 首屏之外。 (from run_77260a4c-bc0-design)
- 2026-11-28 · 设计方向定为 Marker and ink：整幅 #2447E0 墨蓝舞台 + 白卡 + #E4F27A 荧光划痕标出每张卡的原文出处；底色 #F1F4EC、墨 #0E1A3C；标题 Schibsted Grotesk、正文 Instrument Sans。 — why: 配色不是行业习惯色，而是取自冻结文案自带的 /images/notes-hero.png（蓝笔 + 浅绿便利贴），荧光划痕就是产品差异点（每卡带原文锚点）的视觉形态；换色换图前先看这条，否则整站会退回 SaaS 模板。 (from run_77260a4c-bc0-design)

## Open issues
- 2026-11-28 · 这个站的设计阶段首页首屏从未渲染成功：连续 8 轮共 30 余次 render_draft 与 browse 调用全部返回 site_browser_busy:no_free_browser（站长 Cloudflare 账户可同时运行的浏览器长期占满）。渲染不了时可以用 self_check_draft 加手工盒模型核算先推进，但那不能替代像素实测。 — why: 遮挡、真实文字对比度、1440×900 下的实际闭合高度、390 宽主按钮是否真在首屏上半部，这四项只有渲染能量出来；下一轮先把这些量一遍，别把手工核算当成已验收。 (from run_605920e7-d6f-design)

## Lessons
- 2026-11-28 · At 390px the home's h1 is 24–30px, the lede 15px/1.55 capped at 46ch, the tool padding 14px and the notes well 56px tall, so the one primary button still lands in the upper half of the first screen; the "See plans and pr — why: Measured estimate from the draft's own CSS: at the earlier sizes (h1 up to 34px, lede 16px, well textarea 64px) the primary button's top fell at roughly 497px on a 844px-tall phone screen, past the mid-line the QA lane measures for "first action in the upper h (from run_605920e7-d6f-design)
- 2026-11-28 · The home draft's first screen is a first-screen proof, not the whole page: it sets the frozen h1 plus one condensed lede sentence that is exactly design_system.brand_voice.lede; the full frozen opening paragraph and ever — why: The frozen home copy's opening paragraph is ~75 words and would push the tool below the fold at 390px; the doc, the draft and brand_voice.lede now agree word for word, so a later run does not "fix" the draft by pasting the whole paragraph onto the first screen (from run_605920e7-d6f-design)
- 2026-11-28 · The not-ready primary button uses #5B4A1A fill, 2px #8A7A34 edge and a cream #FBF3EC label — never the lighter #8A7A34 fill with #F1E6C4 ink. — why: The lighter pairing measured 3.43:1 for its label, below the 4.5:1 the build check measures; the darker fill reads 7.8:1 and its edge still stands 3.3:1 on the card, so the control stays visibly a control while looking not ready. (from run_605920e7-d6f-design)
