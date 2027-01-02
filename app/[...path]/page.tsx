import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig, resolveRoute, normalizeRoutePath, localePublicPath, isPreviewDeployment } from "@/lib/site-config";
import { loadPageContent } from "@/lib/content-loader";
import { PageRenderer } from "@/components/PageRenderer";

type Params = { path: string[] };

// Alternate slugs that permanently redirect (301) in worker.mjs to their
// canonical page. Emitting a noindexed static fallback pointing its canonical
// URL to the target prevents 404s on static exports and preserves trailingSlash
// and canonical metadata without adding the alias to sitemap.xml.
const LEGACY_REDIRECT_ALIASES: Record<string, string> = {
  "/how-to-paraphrase-without-plagiarizing": "/how-to-paraphrase-in-an-essay/",
};

function canonicalLookupKey(rawPath: string): string {
  const normalized = normalizeRoutePath(rawPath);
  return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

export async function generateStaticParams() {
  // Primary inner pages plus every locale page. The locale homepage is an
  // inner path here ("/es/" -> ["es"]), so it is never filtered out.
  const primary = siteConfig.routes
    .filter((r) => normalizeRoutePath(r.path) !== "/")
    .map((r) => ({ path: r.path.split("/").filter(Boolean) }));
  const seen = new Set(primary.map((entry) => entry.path.join("/")));
  const legacyAliases = Object.keys(LEGACY_REDIRECT_ALIASES)
    .map((alias) => ({ path: alias.split("/").filter(Boolean) }))
    .filter((entry) => !seen.has(entry.path.join("/")));
  const locales = (siteConfig.locales ?? []).flatMap((locale) =>
    locale.routes.map((r) => ({ path: localePublicPath(locale.code, r.path).split("/").filter(Boolean) })));
  return [...primary, ...legacyAliases, ...locales];
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { path } = await params;
  const requestedPath = "/" + (path?.join("/") ?? "");
  const legacyTarget = LEGACY_REDIRECT_ALIASES[canonicalLookupKey(requestedPath)];
  const resolved = resolveRoute(legacyTarget ?? requestedPath);
  const route = resolved?.route;
  const content = route ? await loadPageContent(route.contentKey, route) : null;
  return {
    // The same chain PageRenderer uses for pageTitle/pageDescription.
    title: content?.title || route?.title || content?.h1 || siteConfig.title,
    description: (content?.description || route?.description || content?.heroText || content?.h1 || siteConfig.description || "").slice(0, 300),
    // Next injects this as the first <meta name="robots">. PageRenderer also
    // emits one. They must agree: a preview that leads with index,follow fails
    // tech-seo (QA reads the first tag) and can leak a preview into the index.
    robots: isPreviewDeployment()
      ? { index: false, follow: false }
      : { index: legacyTarget ? false : (route?.index ?? true), follow: true },
  };
}

export default async function CatchAllPage({ params }: { params: Promise<Params> }) {
  const { path } = await params;
  const requestedPath = "/" + (path?.join("/") ?? "");
  const legacyTarget = LEGACY_REDIRECT_ALIASES[canonicalLookupKey(requestedPath)];
  const resolved = resolveRoute(legacyTarget ?? requestedPath);
  if (!resolved) return notFound();
  const route = legacyTarget
    ? {
        ...resolved.route,
        path: resolved.route.path,
        canonical: resolved.route.canonical ?? resolved.route.path,
        index: false,
      }
    : resolved.route;
  const content = await loadPageContent(route.contentKey, route);
  return <PageRenderer route={route} content={content} config={siteConfig} locale={resolved.locale ?? undefined} />;
}
