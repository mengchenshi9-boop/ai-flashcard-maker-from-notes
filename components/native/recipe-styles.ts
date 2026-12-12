// The site's visual recipe: "Marker and ink". One ink-blue stage carries every
// page's opening (the header sits on the same ink), white cards carry the
// tools, and one lime swipe marks the line a card came from. Schibsted Grotesk
// headings, Instrument Sans text. Prose runs in one 726px measure.
// PageRenderer links this file in every page's head (cached, hashed).
export const recipeStyles: string = `
/* Self-hosted fonts (Instrument Sans + Schibsted Grotesk, both SIL OFL).
   font-display: optional keeps the first paint in one layout: the woff2 files
   are preloaded in the head, and if one misses the 100ms block window the
   system fallback stays for the whole visit instead of swapping in mid-load
   (the swap reflow measured 0.29-0.43 CLS on every route). */
@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:400;font-display:optional;src:url('/fonts/instrument-sans-400.woff2') format('woff2')}
@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:700;font-display:optional;src:url('/fonts/instrument-sans-700.woff2') format('woff2')}
@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400;font-display:optional;src:url('/fonts/schibsted-grotesk-400.woff2') format('woff2')}
@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:700;font-display:optional;src:url('/fonts/schibsted-grotesk-700.woff2') format('woff2')}
:root{--background:#F1F4EC;--surface:#FFFFFF;--sunk:#E9EEDF;--wash:#EDF1FB;--wash-deep:#DDE5FB;--text:#0E1A3C;--soft:#43536F;--accent:#2447E0;--accent-hover:#1B37B8;--accent-press:#152C99;--on-accent:#FFFFFF;--secondary:#E4F27A;--result:#F5FAD9;--edge:#6E7C9E;--notready:#5B6AA8;--notready-ink:#F5F7FF;--r-card:12px;--r-control:8px;--s-related:9px;--s-group:18px;--s-section:56px;--container:1200px;--measure:726px;--ease:cubic-bezier(0.22,0.61,0.36,1);--font-display:'Schibsted Grotesk',system-ui,sans-serif;--font-text:'Instrument Sans',system-ui,-apple-system,'Segoe UI',sans-serif}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--background);color:var(--text);font-family:var(--font-text);font-size:17px;line-height:1.65}
h1,h2,h3,.lead{text-wrap:balance;font-family:var(--font-display);font-weight:700;letter-spacing:-0.03em;line-height:1.08;margin:0}
.lede{text-wrap:balance}
p,li,figcaption{text-wrap:pretty}
h1{font-size:clamp(30px,4.2vw,58px)}
h2{font-size:clamp(24px,2.4vw,32px)}
h3{font-size:20px;line-height:1.25}
h4{font-size:17px;line-height:1.3;margin:0}
p{margin:0 0 var(--s-related)}
a{color:var(--accent);text-underline-offset:3px}
.section-body a,.doc a,.figure-credit a,.faq-item a,.format-panel a{text-decoration:underline}
img{max-width:100%;height:auto}
.container{width:100%;max-width:var(--container);margin-inline:auto;padding-inline:clamp(16px,4vw,32px)}
.skip-link{position:fixed;top:8px;left:8px;z-index:60;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);background:var(--surface);color:var(--accent);padding:10px 18px;border-radius:0 0 var(--r-control) 0;font-weight:600}
.skip-link:focus-visible{width:auto;height:auto;clip:auto}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.stage :focus-visible,.site-header :focus-visible{outline-color:var(--on-accent)}
.mark{background:var(--secondary);color:var(--text);padding:0 .18em;-webkit-box-decoration-break:clone;box-decoration-break:clone}

/* Chrome: the header is the top of the ink stage on every page. */
.site-header{background:var(--accent);color:var(--on-accent)}
.site-header-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;row-gap:2px;gap:24px;min-height:60px}
.brand{display:inline-flex;align-items:center;gap:10px;min-height:44px;color:var(--on-accent);text-decoration:none;font-family:var(--font-display);font-weight:700;font-size:17px;letter-spacing:-0.01em;padding:10px 0}
.brand img,.brand svg{width:32px;height:32px;display:block;border-radius:7px}
.site-nav{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.site-nav a{display:inline-block;color:var(--on-accent);text-decoration:none;font-weight:600;font-size:16px;line-height:1;padding:16px 12px;min-height:44px}
.site-signin{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 16px;border:2px solid var(--on-accent);border-radius:var(--r-control);color:var(--on-accent);background:transparent;font:600 15px/1 var(--font-text);text-decoration:none;cursor:pointer;transition:background-color .18s ease,color .18s ease}
.site-signin:hover{background:var(--on-accent);color:var(--accent)}
.plans[data-period="monthly"] .plan-cta--annual{display:none}
.plans[data-period="annual"] .plan-cta--monthly{display:none}
.site-nav a:hover{text-decoration:underline;text-underline-offset:4px}
.site-nav a[aria-current='page']{text-decoration:underline;text-underline-offset:4px}
.stage{background:var(--accent);color:var(--on-accent);padding:24px 0 40px}
.stage-pad{background:var(--accent);color:var(--on-accent);padding:34px 0 30px}
.lede{font-size:19px;line-height:1.5;max-width:52ch;margin-top:10px;color:var(--on-accent)}
.lede--doc{color:rgba(255,255,255,.92);max-width:56ch}
.doc-h1{font-size:clamp(26px,3.2vw,40px)}
.doc-date{margin:14px 0 0;font-size:14px;color:rgba(255,255,255,.85)}

/* Home stage: the tool is the lead; the reference photo narrows beside it. */
.hero-row{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,1fr);gap:24px;align-items:start;margin-top:18px}
.hero-figure{margin:0;min-width:0}
.hero-figure img{width:100%;height:auto;display:block}
/* hero-after: the lede and hero figure sit under the tool (the first screen
   keeps h1 + tool above the fold; the intro text reads below it). */
.hero-after{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,1fr);gap:24px;align-items:start;margin-top:18px}
.stage .figure-caption,.stage .figure-credit{color:rgba(255,255,255,.88)}
.stage .figure-credit a{color:var(--on-accent)}

/* The tools. */
.tool-card{background:var(--surface);border-radius:var(--r-card);padding:24px;color:var(--text)}
.tool-card--compact{padding:20px}
.dropzone{position:relative;display:flex;flex-wrap:wrap;gap:12px;align-items:center;min-height:84px;padding:14px 16px;border-radius:var(--r-control);background:transparent;transition:background-color .18s ease;cursor:pointer}
.dropzone::after{content:"";position:absolute;inset:0;border:2px dashed var(--accent);border-radius:inherit;pointer-events:none;transition:border-color .18s ease}
.dropzone--drag{background:var(--wash)}
.dropzone--drag::after{border-style:solid;border-color:var(--accent-press)}
.dropzone:focus-within{outline:3px solid var(--accent);outline-offset:2px}
.dropzone:hover{border-color:var(--accent-hover)}
.dropzone--drag{background:var(--wash);border-color:var(--accent-press);border-style:solid}
.dropzone:focus-within{outline:3px solid var(--accent);outline-offset:2px}
.dropzone-main{min-width:0;flex:1 1 240px}
.dropzone-line1{display:block;font-weight:600;font-size:16px;overflow-wrap:anywhere}
.dropzone-line2{display:block;margin-top:2px;font-size:14px;color:var(--soft)}
.visually-hidden-input,.visually-hidden-file{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;white-space:nowrap}
.rec-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.rec-row>*{min-width:0}
.field--inline{min-width:0;flex-wrap:wrap}
.select-wrap{min-width:0;max-width:100%}
.select-wrap select{width:100%;min-width:0;max-width:100%}
.rec-name{flex:1 1 200px;min-width:0;font-size:15px;color:var(--soft);overflow-wrap:anywhere}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;border-radius:var(--r-control);border:2px solid transparent;font:600 16px/1.1 var(--font-text);cursor:pointer;transition:background-color .18s ease,color .18s ease,border-color .18s ease,transform .12s ease;text-decoration:none}
.btn--primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.btn--primary:hover{background:var(--accent-hover);border-color:var(--accent-hover)}
.btn--primary:active{background:var(--accent-press);border-color:var(--accent-press);transform:translateY(1px)}
.btn--primary[aria-disabled='true']{background:var(--notready);border-color:var(--notready);color:var(--notready-ink);cursor:not-allowed}
.btn--primary[aria-disabled='true']:hover{background:var(--notready);border-color:var(--notready)}
.btn--primary[aria-disabled='true']:active{transform:none}
/* The tool's primary button before it has what it needs: the same shape and hue
   at lowered contrast, its label saying what is missing — and the press stays
   live so it answers by pointing at the first empty input (Playwright 1.42+
   refuses to click aria-disabled buttons, so the state is carried by the class). */
.btn--primary.btn--notready{background:var(--notready);border-color:var(--notready);color:var(--notready-ink);cursor:not-allowed}
.btn--primary.btn--notready:hover{background:var(--notready);border-color:var(--notready)}
.btn--primary.btn--notready:active{transform:none}
.btn--outline{background:var(--surface);color:var(--accent);border-color:var(--accent)}
.btn--outline:hover{background:var(--wash)}
.btn--outline:active{background:var(--wash-deep)}
.btn--sm{min-height:40px;padding:0 16px;border-radius:var(--r-control)}
.link-quiet{display:inline-flex;align-items:center;min-height:24px;padding:6px 2px;color:var(--soft);text-decoration:underline;text-underline-offset:3px;background:none;border:0;font:inherit;font-size:14px;cursor:pointer}
.link-quiet:hover{color:var(--accent)}
.link-quiet--ink{color:var(--text)}
.tool-example{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:2px 0 0;font-size:13px;line-height:1.3}
.tool-example__credit{color:var(--soft);font-size:13px}
.capability-actions{margin-top:10px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.capability-actions>*{min-width:0;max-width:100%}
.field{display:block;margin-top:14px}
.field>span,.field-label{display:block;font-size:14px;font-weight:600;color:var(--soft);margin-bottom:6px}
.field--inline{display:flex;align-items:center;gap:8px;margin-top:0}
.field--inline .field-label{margin-bottom:0;white-space:nowrap}
.field textarea,.field input,.field select{width:100%;min-height:48px;padding:11px 13px;border:2px solid var(--edge);border-radius:var(--r-control);background:var(--surface);color:var(--text);font:400 16px/1.5 var(--font-text)}
.field textarea{min-height:64px;resize:vertical}
.select-wrap{display:inline-flex;min-width:96px}
.field select{appearance:none;padding-right:40px;background-image:linear-gradient(45deg,transparent 49%,var(--text) 49%,var(--text) 55%,transparent 55%),linear-gradient(-45deg,transparent 49%,var(--text) 49%,var(--text) 55%,transparent 55%);background-position:calc(100% - 26px) 55%,calc(100% - 19px) 55%;background-size:8px 8px;background-repeat:no-repeat}
.field input[type='range']{min-height:44px;accent-color:var(--accent)}
.field input[type='checkbox'],.field input[type='radio']{width:20px;height:20px;min-height:20px;accent-color:var(--accent)}
.field input:hover,.field textarea:hover,.field select:hover{border-color:var(--soft)}
.field input:focus-visible,.field textarea:focus-visible,.field select:focus-visible{border-color:var(--accent);outline:3px solid var(--accent);outline-offset:2px}
.field textarea.invalid,.field input.invalid,.field-invalid{border-width:3px;border-color:var(--text)}
.field-error{margin:8px 0 0;font-size:14px;line-height:1.45;color:var(--text)}
.tool-brandline{margin:14px 0 0;font-size:14px;color:var(--soft)}
.deck-saved-note{margin:10px 0 0;font-size:14px;color:var(--soft)}

/* Working and answered states. */
.progress-block{margin-top:14px}
.progress-line{font-size:15px;font-weight:600;color:var(--text);margin:0}
.progress-note{margin:4px 0 0;font-size:14px;color:var(--soft)}
.progress{height:10px;border-radius:6px;background:#DCE2F2;overflow:hidden;margin-top:10px}
.progress-fill{display:block;height:100%;background:var(--accent);width:0;transition:width .3s linear}
.progress-fill--run{width:36%;animation:run-bar 1.1s var(--ease) infinite}
@keyframes run-bar{from{transform:translateX(-110%)}to{transform:translateX(320%)}}
.result-panel{background:var(--result);border-radius:var(--r-card);padding:14px 18px;margin-top:14px}
.result-panel[data-state-variant='error']{background:var(--surface);box-shadow:inset 3px 0 0 var(--secondary)}
.panel-heading{font-size:16px;margin:0}
.transcript-text{margin:8px 0 0;font-size:15px;line-height:1.6;max-height:180px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
.transcript-block{margin-top:14px;display:grid;gap:12px}

/* The finished deck. */
.deck{margin-top:14px;background:var(--result);border-radius:var(--r-card);padding:12px 16px}
.deck-count{margin:0;font-size:15px;font-weight:600;color:var(--text);display:flex;flex-wrap:wrap;gap:2px 16px;align-items:baseline}
.deck-count__links{margin-left:auto;display:inline-flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline}
.deck-count__links .link-quiet,.deck-count__plan{white-space:nowrap}
.deck-count__plan{color:var(--soft);font-size:13px;font-weight:500;line-height:1.3}
.upgrade-prompt{margin-top:12px;background:var(--surface);border-radius:var(--r-card);padding:14px 16px;display:grid;gap:10px;box-shadow:inset 3px 0 0 var(--secondary)}
.upgrade-prompt__text{margin:0;font-size:15px;line-height:1.5;color:var(--text)}
.upgrade-prompt .btn{justify-self:start}
/* Result-moment paywall card (experiment exp-paywall-instrument-1212):
   one offer card after a deck exists, on the site's own variables. Never
   rendered beside the limit-moment prompt — exactly one paid choice shows. */
.paywall-card{margin-top:12px;background:var(--surface);border:2px solid var(--accent);border-radius:var(--r-card);padding:14px 16px;display:grid;gap:10px}
.paywall-card__title{margin:0;font-family:var(--font-display);font-size:17px;font-weight:700;line-height:1.4;color:var(--text)}
.paywall-card__list{margin:0;padding-left:20px;display:grid;gap:4px;font-size:14px;line-height:1.5;color:var(--text)}
.paywall-card__cta{width:100%}
.paywall-card__fine{margin:0;font-size:13px;color:var(--soft)}
@media (max-width:640px){.deck-count__plan{white-space:normal}}
@media (max-width:640px){.deck-count__links{margin-left:0;width:100%;justify-content:space-between}}
.deck-meta{font-size:18px;font-weight:600;margin:0}
.deck-scroll{max-height:130px;overflow-y:auto;margin-top:8px;padding-right:4px;scrollbar-width:thin}
.deck-scroll::-webkit-scrollbar{width:8px}
.deck-scroll::-webkit-scrollbar-thumb{background:var(--wash-deep);border-radius:4px}
.deck-cards{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.deck-card{background:var(--surface);border-radius:8px;padding:12px 14px;animation:card-land .32s var(--ease) both}
.deck-card .tag,.tag{font-size:13px;font-weight:600;color:var(--soft);display:block}
.deck-front{font-size:16px;line-height:1.4;margin:5px 0 0;font-weight:600;overflow-wrap:anywhere}
.deck-back{font-size:15px;line-height:1.5;margin:4px 0 0;overflow-wrap:anywhere}
.deck-src{font-size:13px;line-height:1.45;margin:8px 0 0;color:var(--soft);overflow-wrap:anywhere}
.deck-actions{margin-top:12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.swipe{position:relative;z-index:0;white-space:normal;font-style:normal}
.swipe::after{content:'';position:absolute;inset:-1px -3px;background:var(--secondary);z-index:-1;transform-origin:left center;animation:swipe-in .32s var(--ease) both}
@keyframes swipe-in{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes card-land{from{transform:translateY(8px);opacity:0}to{transform:translateY(0);opacity:1}}
.alert{background:var(--surface);box-shadow:inset 3px 0 0 var(--secondary);border-radius:var(--r-control);padding:10px 14px;font-size:15px;line-height:1.5;margin:0 0 var(--s-related)}

/* Page body: prose runs in one measure; grids use the full container. */
.page-body{padding-bottom:8px}
.section{padding:var(--s-section) 0 0}
.section-copy{max-width:var(--measure);margin-inline:auto}
.section-lead{font-size:18px;line-height:1.55;max-width:var(--measure)}
.section-body{max-width:var(--measure)}
.section--cta{padding-bottom:72px}
.cta-row{display:flex;flex-wrap:wrap;gap:18px;align-items:center}
.row-6-6{display:grid;grid-template-columns:minmax(0,var(--measure)) minmax(0,1fr);gap:32px;align-items:start}
.row-7-5{display:grid;grid-template-columns:minmax(0,var(--measure)) minmax(0,1fr);gap:32px;align-items:start}
.formats-side{display:grid;gap:18px;align-content:start}
.steps{list-style:none;counter-reset:step;margin:var(--s-group) 0 0;padding:0;display:grid;gap:16px}
/* Each step scans in two columns: the bold title holds a left rail, the body
   reads beside it; line heights stay tight so an item reads as one block. */
.steps li{position:relative;padding-left:34px;display:grid;grid-template-columns:190px minmax(0,1fr);column-gap:18px;align-items:baseline;line-height:1.55}
.steps li::before{counter-increment:step;content:counter(step);position:absolute;left:0;top:1px;width:24px;height:24px;border-radius:7px;background:var(--secondary);color:var(--text);font:700 14px/24px var(--font-display);text-align:center}
.steps h3,.steps strong{font-size:17px;line-height:1.35}
.steps p,.steps__body{margin:0;font-size:15px;line-height:1.55;color:var(--soft)}
.steps__body{display:block}
/* Mobile header nav: the inline links fold behind a Menu toggle on phones. */
.mobile-nav{display:none}
.format-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:var(--s-group)}
.format-panel{background:var(--surface);border-radius:var(--r-card);padding:16px}
.format-panel h3{font-size:17px}
.format-panel p{margin:6px 0 0;font-size:15px;line-height:1.55;color:var(--soft)}
.contact-topics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:var(--s-group)}
.figure{margin:0}
.figure img{display:block;width:100%;height:auto;object-fit:cover}
.figure--43 img{aspect-ratio:4/3}
.figure figcaption{font-size:13px;line-height:1.5;color:var(--soft);margin-top:8px}
.figure-credit{display:inline}
.figure-plan{max-width:520px}
.faq{max-width:var(--measure)}
.faq-item{margin-top:26px}
.faq-item h3{font-size:19px}
.faq-item p{margin:8px 0 0}

/* Pricing. */
.seg{display:inline-flex;background:var(--wash);border-radius:var(--r-control);padding:3px;gap:3px;margin-top:var(--s-group)}
.seg-btn{min-height:40px;padding:0 18px;border:0;border-radius:6px;background:transparent;color:var(--text);font:600 15px/1 var(--font-text);cursor:pointer}
.seg-btn:hover{background:var(--wash-deep)}
.seg-btn--on{background:var(--accent);color:var(--on-accent)}
.seg-btn--on:hover{background:var(--accent-hover)}
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:var(--s-group);align-items:stretch}
.plan-card{background:var(--surface);border-radius:var(--r-card);padding:24px;display:flex;flex-direction:column;gap:10px}
.plan-card--rec{border:2px solid var(--accent)}
.plan-name{font-size:20px}
.plan-flag{margin:0;font-size:13px;font-weight:700;color:var(--accent)}
.plan-price{margin:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:8px}
.price-big{font-family:var(--font-display);font-weight:700;font-size:40px;line-height:1;letter-spacing:-0.03em}
.price-note{font-size:14px;color:var(--soft)}
.plan-sub{margin:0;font-size:14px;color:var(--soft)}
.plan-includes{margin:2px 0 0;padding:0;list-style:none;font-size:15px;line-height:1.5;color:var(--soft)}
.plan-includes li{padding:5px 0 5px 22px;position:relative}
.plan-includes li::before{content:"✓";position:absolute;left:0;top:5px;color:var(--accent);font-weight:700}
.plan-body{margin:0;font-size:15px;line-height:1.55;color:var(--soft)}
.page-updated{margin:var(--s-group) 0 0;font-size:13px;color:var(--soft)}
.table-checked{margin:14px 0 0;font-size:13px;color:var(--soft)}
.doc-head .page-updated{color:rgba(255,255,255,.84)}
.plan-cta{margin-top:auto}
.table-wrap{overflow-x:auto;margin-top:var(--s-group);border-radius:var(--r-card);-webkit-overflow-scrolling:touch}
table.compare-table{width:100%;border-collapse:separate;border-spacing:0;background:var(--surface);min-width:640px;font-size:15px}
table.compare-table caption{caption-side:top;text-align:left;font-size:14px;color:var(--soft);padding:0 0 10px}
table.compare-table thead th{background:var(--accent);color:var(--on-accent);text-align:left;font-weight:600;padding:14px 16px}
table.compare-table tbody th{font-weight:600;text-align:left;color:var(--text);padding:13px 16px;vertical-align:top}
table.compare-table td{padding:13px 16px;border-top:1px solid var(--sunk);vertical-align:top;line-height:1.5}
.table-note{font-size:13px;color:var(--soft);margin-top:8px}

/* Legal documents. */
.doc{max-width:var(--measure);margin-inline:auto;padding-bottom:64px}
.doc h2{font-size:21px;margin:34px 0 0}
.doc h3{font-size:17px;margin:18px 0 0}
.doc p{margin:8px 0 0}
.doc-item{margin-top:14px}
.doc-back{margin:36px 0 0}
.legal-note{font-size:14px;color:var(--soft)}

/* Contact. */
.contact-grid{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:32px;align-items:start;margin-top:var(--s-group)}
.contact-card{background:var(--surface);border-radius:var(--r-card);padding:24px}
.contact-retention{margin:10px 0 0;font-size:13px;line-height:1.45;color:var(--soft)}
.form-status{margin-top:10px;font-size:15px;line-height:1.5;min-height:1.5em}
.info-list{list-style:none;margin:var(--s-group) 0 0;padding:0;display:grid;gap:14px}
.info-list strong{display:block;font-size:17px}
.info-list p{margin:2px 0 0;font-size:15px;line-height:1.55;color:var(--soft)}

/* Footer. */
.site-footer{background:var(--accent);color:var(--on-accent);padding:44px 0 28px;margin-top:64px}
.site-footer a{color:rgba(255,255,255,.92)}
.footer-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,2.6fr);gap:32px;align-items:start}
.footer-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:24px;align-content:start}
.footer-group h3{font-size:14px;font-weight:700;margin:0 0 10px;color:var(--on-accent)}
.footer-group ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.footer-group a{display:inline-block;min-height:44px;padding:11px 2px;text-decoration:none;font-size:15px}
.footer-group a:hover{text-decoration:underline;color:var(--on-accent)}
.footer-brand .brand{flex-direction:column;align-items:flex-start;gap:6px;min-height:0}
.footer-small{margin:36px 0 0;font-size:13px;line-height:1.6;color:rgba(255,255,255,.85);max-width:none}

@media (max-width:1024px){
.hero-row{grid-template-columns:minmax(0,1fr)}
.hero-after{grid-template-columns:minmax(0,1fr)}
.hero-figure{max-width:520px}
.row-6-6,.row-7-5,.contact-grid{grid-template-columns:minmax(0,1fr)}
.contact-topics{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
}
@media (max-width:900px){
.plans{grid-template-columns:minmax(0,1fr)}
.footer-grid{grid-template-columns:1fr 1fr}
}
@media (max-width:700px){
.stage{padding:4px 0 20px}
.stage-pad{padding:24px 0 22px}
.site-header-row{min-height:52px;gap:12px}
.brand{font-size:12.5px;letter-spacing:0;padding:8px 0}
.site-nav{gap:4px}
.site-nav{display:none}
.mobile-nav{display:block;position:relative;margin-left:auto}
.mobile-nav summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;min-height:40px;padding:8px 14px;border:1px solid rgba(255,255,255,.45);border-radius:8px;color:var(--on-accent);font-weight:600;font-size:14px}
.mobile-nav summary::-webkit-details-marker{display:none}
.mobile-nav[open] summary{background:rgba(255,255,255,.14)}
.mobile-nav-panel{position:absolute;right:0;top:calc(100% + 6px);z-index:40;background:#fff;border:1px solid rgba(9,20,40,.18);border-radius:10px;box-shadow:0 12px 28px rgba(9,20,40,.22);display:grid;padding:6px;min-width:210px}
.mobile-nav-panel a{padding:10px 12px;color:var(--text);text-decoration:none;font-size:14px;border-radius:6px}
.mobile-nav-panel a:hover{background:#f0f4fa}
.mobile-nav-panel a[aria-current="page"]{background:#eef3fb;font-weight:700}
.site-nav a{padding:10px 6px;font-size:13px}
.brand{font-size:16px;padding:8px 0}
h1{font-size:clamp(25px,7vw,30px)}
.lede{font-size:14px;line-height:1.5;max-width:46ch}
.doc-h1{font-size:clamp(24px,6.4vw,30px)}
.hero-row{margin-top:8px;gap:20px}
.hero-after{margin-top:8px;gap:20px}
.hero-figure{max-width:none}
.tool-card{padding:12px 14px}
.tool-card--compact{padding:12px 14px}
.dropzone{min-height:46px;padding:6px 8px;gap:8px;flex-wrap:nowrap}
.dropzone .btn{padding:8px 10px;font-size:14px}
.dropzone-line1{font-size:14px;overflow-wrap:anywhere}
.dropzone-line2{font-size:12px}
.field{margin-top:8px}
.field-label{font-size:13px;margin-bottom:4px}
.field textarea{height:38px;min-height:38px}
.field--notes .field-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.tool-example{gap:4px;margin:0;font-size:12px;line-height:1.25}
.tool-example .btn{padding:6px 10px;font-size:12px;line-height:1.3}
.tool-example__credit{font-size:12px;line-height:1.3}
.capability-actions{margin-top:6px}
.deck-cards{grid-template-columns:minmax(0,1fr)}
.deck-scroll{max-height:200px}
.section{padding:40px 0 0}
.section--cta{padding-bottom:48px}
.format-grid{grid-template-columns:minmax(0,1fr)}
.price-big{font-size:34px}
.steps li{grid-template-columns:minmax(0,1fr);padding-left:30px}
.site-footer{margin-top:40px;padding:36px 0 24px}
.footer-grid{grid-template-columns:1fr}
}
/* Deck result: the actions under the cards, the AI lane, the review drill and
   the per-card edit controls. */
.deck-note-line{margin:8px 0 0;font-size:13px;line-height:1.45;color:var(--soft)}
.ai-lane{display:flex;flex-direction:column;gap:2px;min-width:0}
.ai-note{font-size:13px;line-height:1.5;color:#40506e;margin:0;max-width:52ch}
.link-quiet{background:none;border:none;padding:6px 2px;color:var(--accent);font:inherit;font-size:14px;font-weight:600;text-decoration:underline;text-underline-offset:2px;cursor:pointer;min-height:28px}
.link-quiet:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
/* Owner principle P32: every clickable element is at least 40×40. The
   "Try a real example" actions sit beside the primary control, so they get
   the full 40px height; quieter in-card links keep their own smaller rule. */
.tool-example .link-quiet{min-height:40px}
.drill{display:flex;flex-direction:column;gap:12px;align-items:flex-start;background:#eef2fb;border-radius:var(--r-card);padding:18px}
.drill-meta{font-size:14px;margin:0;font-weight:600;color:#40506e}
.drill-front{font-size:18px;font-weight:700;margin:0;line-height:1.45;color:var(--text)}
.drill-back{font-size:16px;margin:0;line-height:1.5;color:var(--text)}
.drill-anchor{font-size:13px;color:#40506e;margin:0}
.drill-summary{font-size:16px;margin:0;font-weight:600;color:var(--text)}
.drill-actions,.rate-row,.deck-card-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.deck-card-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
.deck-card-actions .link-quiet{font-size:13px;min-height:24px}
.deck-edit{display:flex;flex-direction:column;gap:8px;width:100%}
.deck-edit textarea{width:100%;min-height:52px;padding:8px 10px;border:1.5px solid var(--accent);border-radius:var(--r-control);background:#fff;color:var(--text);font:inherit;font-size:15px;resize:vertical}
.deck-edit textarea:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.btn--sm{min-height:40px;padding:8px 16px;font-size:14px}
.tool-error-line{font-size:14px;color:#8a2d2d;margin:8px 0 0}
@media (prefers-reduced-motion:reduce){
*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
.deckcard,.deck-card,.swipe::after{animation:none;opacity:1;transform:none}
.progress-fill--run{animation:none;transform:none;width:60%}
}
`;
