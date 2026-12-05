// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>;
// the platform ships no stylesheet of its own, so the site's look is this
// recipe and the styles its engineer writes. Rules that fetch, execute or
// cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#14171E;--surface:#1D222C;--text:#EFEDE4;--accent:#F2B33D;--secondary:#A9B6C4;--ink-on-accent:#14171E;--radius-card:16px;--radius-control:10px;--container:1160px;--measure:72ch;} html{background:var(--background);color:var(--text);} body{font-family:'Figtree','Segoe UI',sans-serif;font-size:17px;line-height:1.6;margin:0;} h1,h2,h3,.lead{text-wrap:balance;font-family:'Sora','Figtree',sans-serif;letter-spacing:-0.01em;} p,li,figcaption{text-wrap:pretty;} a{color:var(--accent);} ::selection{background:var(--accent);color:var(--ink-on-accent);} :focus-visible{outline:2px solid var(--accent);outline-offset:2px;} @media (prefers-reduced-motion: reduce){*{animation-duration:0.01ms !important;transition-duration:0.01ms !important;}}";
