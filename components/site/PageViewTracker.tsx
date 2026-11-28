"use client";

import { useEffect } from "react";
import { trackPageView } from "../../lib/events";

/**
 * Reports page_view once per mount, the way the measurement contract defines
 * it: the same way on every page view, with entrance (first page view of the
 * tab or an external referrer) and returning on the entrance.
 */
export function PageViewTracker() {
  useEffect(() => {
    trackPageView();
  }, []);
  return null;
}
