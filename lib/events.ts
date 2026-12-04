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

/** Fire one named event at most once per page load per key. Used for
 * paywall_shown (a reason is shown once per page, however many times the
 * visitor re-triggers the control) so measurement never spams. */
const firedOnce = new Set<string>();
export function trackOnce(key: string, name: string, props: EventProps = {}) {
  if (firedOnce.has(key)) return;
  firedOnce.add(key);
  track(name, props);
}

/** In-memory attempt id, generated once per page load: it groups a task's
 * first start with its complete or error without any cross-visit identifier
 * (no cookie, storage or fingerprint). */
let pageAttemptId = "";
export function attemptId(): string {
  if (!pageAttemptId) {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      pageAttemptId = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
        b.toString(16).padStart(2, "0")
      ).join("");
    } else {
      pageAttemptId = Math.random().toString(16).slice(2).padEnd(16, "0").slice(0, 16);
    }
  }
  return pageAttemptId;
}

/** One tool job, from the start press to its result or failure. tool_job is
 * reported once per job, at the first thing the visitor does after it ends
 * (play | download | adjust | retry | another) — or "leave", sent from the
 * pagehide listener when the page goes first. Properties describe the job,
 * never its content: no file name, nothing the visitor gave. */
export type JobNext = "play" | "download" | "adjust" | "retry" | "another" | "leave";

export type ToolJob = {
  begin(meta?: EventProps): void;
  end(outcome: "ok" | "error" | "stopped", reason?: string, extra?: EventProps): void;
  hasPending(): boolean;
  next(step: Exclude<JobNext, "leave">): void;
  /** Attach the pagehide "leave" reporter; returns its remover. */
  listen(): () => void;
};

export function createToolJob(tool: string, lane: "device" | "cloud" = "device"): ToolJob {
  let startMs = 0;
  let meta: EventProps = {};
  let pending: EventProps | null = null;
  let attached = false;
  const onLeave = () => {
    if (!pending) return;
    track("tool_job", { ...pending, next: "leave" });
    pending = null;
  };
  return {
    begin(m: EventProps = {}) {
      startMs = Date.now();
      meta = m;
    },
    end(outcome, reason, extra) {
      pending = {
        tool,
        lane,
        outcome,
        ms: Date.now() - startMs,
        ...(reason ? { reason } : {}),
        ...meta,
        ...(extra ?? {}),
      };
    },
    hasPending: () => pending !== null,
    next(step) {
      if (!pending) return;
      track("tool_job", { ...pending, next: step });
      pending = null;
    },
    listen() {
      if (typeof window === "undefined" || attached) return () => {};
      attached = true;
      window.addEventListener("pagehide", onLeave);
      return () => {
        window.removeEventListener("pagehide", onLeave);
        attached = false;
      };
    },
  };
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
