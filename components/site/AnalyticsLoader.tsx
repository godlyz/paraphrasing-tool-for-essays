"use client";

import { useEffect } from "react";
import { siteConfig, isPreviewDeployment } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

/** Append one vendor script to the head with its attributes. */
function appendScript(src: string, attrs: Record<string, string>) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [key, value] of Object.entries(attrs)) {
    script.setAttribute(key, value);
  }
  script.setAttribute("data-shipsite-analytics", "1");
  document.head.appendChild(script);
}

/**
 * Loads the owner's analytics tags (lib/site-config.json, analyticsTags) on a
 * production build only. Renders nothing; the vendors' bootstrap runs as
 * ordinary code in this effect, each script element marked so it never
 * double-mounts.
 */
export function AnalyticsLoader() {
  useEffect(() => {
    if (isPreviewDeployment()) return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;
    if (document.head.querySelector("script[data-shipsite-analytics]")) return;

    const { ga4, gtm, clarity, cloudflare, plausible } = tags;

    if (ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag("js", new Date());
      window.gtag("config", ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`, {});
    }

    if (gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`, {});
    }

    if (clarity) {
      window.clarity =
        window.clarity ||
        function clarity(...args: unknown[]) {
          (window.clarity!.q = window.clarity!.q || []).push(args);
        };
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`, {});
    }

    if (cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: cloudflare }),
      });
    }

    if (plausible?.src) {
      try {
        if (new URL(plausible.src).protocol === "https:") {
          appendScript(plausible.src, { "data-domain": plausible.domain ?? "" });
        }
      } catch {
        // An invalid src is skipped, never loaded.
      }
    }
  }, []);

  return null;
}
