"use client";

import { useEffect } from "react";

/**
 * The owner's analytics tags, rendered on the production build only.
 *
 * The ids come from lib/site-config.json's analyticsTags (passed down from
 * the root layout, which reads siteConfig.analyticsTags server-side so the
 * whole config is never bundled for the client): Shipsite keeps that object
 * current from the owner's settings, so a later id change needs no code here
 * and this file names no id and reads no build-time environment variable.
 *
 * Each vendor loads only when its key is present. The vendors' bootstraps
 * are ordinary code in this effect, never script text; every URL this file
 * names is one of the five vendors' own script hosts.
 *
 * GA4        dataLayer + gtag(), then https://www.googletagmanager.com/gtag/js?id=<ga4>
 * Clarity    window.clarity queue function, then https://www.clarity.ms/tag/<id>
 * GTM        dataLayer gtm.start event, then https://www.googletagmanager.com/gtm.js?id=<gtm>
 * Cloudflare https://static.cloudflareinsights.com/beacon.min.js + data-cf-beacon
 * Plausible  analyticsTags.plausible.src (read from the config, never written here)
 *            + data-domain
 */

type PlausibleTags = { src?: string; domain?: string };
export type AnalyticsTagsConfig = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: PlausibleTags;
};

type GtagFn = (...args: unknown[]) => void;
type ClarityFn = GtagFn & { q?: unknown[] };

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagFn;
    clarity?: ClarityFn;
  }
}

// A guard against a second injection (a re-mounted layout in development).
let injected = false;

export function AnalyticsTags({ analyticsTags }: { analyticsTags?: AnalyticsTagsConfig }) {
  useEffect(() => {
    if (!analyticsTags) return;
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (injected) return;
    injected = true;

    const appendScript = (script: HTMLScriptElement) => {
      document.head.appendChild(script);
    };

    // Google Analytics 4: gtag.js bootstrap as code, then the loader script.
    const ga4 = typeof analyticsTags.ga4 === "string" ? analyticsTags.ga4.trim() : "";
    if (ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        (window.dataLayer as unknown[]).push(args);
      };
      window.gtag("js", new Date());
      window.gtag("config", ga4);
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`;
      appendScript(script);
    }

    // Microsoft Clarity: the queue function as code, then the tag script.
    const clarityId = typeof analyticsTags.clarity === "string" ? analyticsTags.clarity.trim() : "";
    if (clarityId) {
      if (!window.clarity) {
        const clarity = ((...args: unknown[]) => {
          (clarity.q = clarity.q || []).push(args);
        }) as ClarityFn;
        window.clarity = clarity;
      }
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`;
      appendScript(script);
    }

    // Google Tag Manager: the gtm.start event, then the container script.
    const gtmId = typeof analyticsTags.gtm === "string" ? analyticsTags.gtm.trim() : "";
    if (gtmId) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
      appendScript(script);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    const cloudflareToken =
      typeof analyticsTags.cloudflare === "string" ? analyticsTags.cloudflare.trim() : "";
    if (cloudflareToken) {
      const script = document.createElement("script");
      script.defer = true;
      script.src = "https://static.cloudflareinsights.com/beacon.min.js";
      script.setAttribute("data-cf-beacon", JSON.stringify({ token: cloudflareToken }));
      appendScript(script);
    }

    // Plausible: src and data-domain read from the config, never written here.
    const plausible = analyticsTags.plausible;
    const plausibleSrc = plausible && typeof plausible.src === "string" ? plausible.src.trim() : "";
    const plausibleDomain =
      plausible && typeof plausible.domain === "string" ? plausible.domain.trim() : "";
    if (plausibleSrc && plausibleDomain) {
      const script = document.createElement("script");
      script.defer = true;
      script.setAttribute("data-domain", plausibleDomain);
      script.src = plausibleSrc;
      appendScript(script);
    }
  }, [analyticsTags]);

  return null;
}
