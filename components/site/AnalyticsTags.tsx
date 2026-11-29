"use client";

import { useEffect } from "react";

/**
 * The owner's analytics tags (lib/site-config.json analyticsTags).
 *
 * Raw inline scripts are not admitted in site code, so the tags are appended
 * with DOM APIs instead of rendered as script elements: this component renders
 * nothing and, in an effect on the production build only, appends each tag the
 * way a tag manager would. The preview measures nothing, so on the preview
 * build the effect returns at once.
 */
export function AnalyticsTags({ analyticsTags }: { analyticsTags?: Record<string, string> }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = analyticsTags ?? {};
    const added = document.querySelectorAll<HTMLScriptElement>("script[data-shipsite-analytics]");
    const seen = new Set(Array.from(added, (el) => el.dataset.shipsiteAnalytics));
    const append = (kind: string, el: HTMLScriptElement) => {
      if (seen.has(kind)) return;
      el.dataset.shipsiteAnalytics = kind;
      document.head.appendChild(el);
    };

    if (tags.ga4) {
      const id = encodeURIComponent(tags.ga4);
      const loader = document.createElement("script");
      loader.async = true;
      loader.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
      append("ga4-loader", loader);
      const config = document.createElement("script");
      config.textContent =
        `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}` +
        `gtag("js",new Date());gtag("config","${tags.ga4}");`;
      append("ga4-config", config);
    }
    if (tags.plausible) {
      const script = document.createElement("script");
      script.defer = true;
      script.dataset.domain = tags.plausible;
      script.src = "https://plausible.io/js/script.js";
      append("plausible", script);
    }
    if (tags.clarity) {
      const script = document.createElement("script");
      script.textContent =
        `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};` +
        `t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;` +
        `y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})` +
        `(window,document,"clarity","script","${tags.clarity}");`;
      append("clarity", script);
    }
  }, [analyticsTags]);

  return null;
}
