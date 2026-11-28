// The site's own measurement plumbing. Every event a visitor action produces
// is pushed to window.__shipsiteEvents, POSTed to the site's own Worker
// (which keeps it in D1), and mirrored to whichever analytics platform the
// page has loaded (the loader in SiteChrome only loads them in production,
// from lib/site-config.json analyticsTags). This module never imports
// lib/site-config: client code here only touches browser globals.

type EventProps = Record<string, string | number | boolean>;

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string }[];
  }
}

/** Report one named event with its properties. Safe on the server (no-op). */
export function track(name: string, props: EventProps = {}) {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  const at = new Date().toISOString();
  window.__shipsiteEvents = window.__shipsiteEvents ?? [];
  window.__shipsiteEvents.push({ name, path, at });

  const payload = JSON.stringify({ name, path, props });
  try {
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/_site/events", new Blob([payload], { type: "application/json" }));
    } else {
      void fetch("/api/_site/events", {
        method: "POST",
        body: payload,
        keepalive: true,
        headers: { "content-type": "application/json" },
      });
    }
  } catch {
    /* measurement must never break the tool */
  }

  // Mirror to the analytics platforms the page loaded, when they exist.
  const w = window as unknown as {
    gtag?: (...args: unknown[]) => void;
    plausible?: (name: string, options?: { props?: EventProps }) => void;
    clarity?: (...args: unknown[]) => void;
  };
  try {
    w.gtag?.("event", name, props);
    w.plausible?.(name, { props });
    if (w.clarity) {
      w.clarity("event", name);
      w.clarity("set", "funnel_step", name);
    }
  } catch {
    /* same */
  }
}

/** page_view on every page load: entrance on the tab's first view (or an
 * external referrer), carrying returning when this browser visited on an
 * earlier day. */
export function trackPageView() {
  if (typeof window === "undefined") return;
  try {
    const tabKey = "afm_entrance";
    const firstInTab = !window.sessionStorage.getItem(tabKey);
    window.sessionStorage.setItem(tabKey, "1");
    let externalRef = false;
    try {
      externalRef = Boolean(document.referrer) && new URL(document.referrer).host !== window.location.host;
    } catch {
      externalRef = false;
    }
    const today = new Date().toISOString().slice(0, 10);
    const lastDay = window.localStorage.getItem("afm_last_day");
    const returning = Boolean(lastDay) && lastDay !== today;
    window.localStorage.setItem("afm_last_day", today);
    if (firstInTab || externalRef) {
      track("page_view", { entrance: true, returning });
    } else {
      track("page_view", {});
    }
  } catch {
    track("page_view", {});
  }
}
