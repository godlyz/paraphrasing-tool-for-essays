"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Brand, Footer, Header } from "@/components/Layout";
import { AnalyticsLoader } from "@/components/site/AnalyticsLoader";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

type Props = { config: SiteConfig; currentPath?: string };

const GUIDE_COMPARISON_PATHS = new Set([
  "/how-to-paraphrase-in-an-essay",
  "/free-quillbot-alternative-for-essays",
  "/free-paraphrasing-tool-ahrefs",
]);

const RELATED_GUIDE_LINKS = [
  {
    href: "/",
    label: "Homepage paraphrasing tool",
    description: "Rewrite up to 500 words locally in your browser with sentence-by-sentence diffs and no sign-up.",
  },
  {
    href: "/how-to-paraphrase-in-an-essay/",
    label: "How to paraphrase without plagiarizing",
    description: "Five-step workflow, patchwriting examples, citation formats, and pre-paste checklist.",
  },
  {
    href: "/free-quillbot-alternative-for-essays/",
    label: "Free QuillBot alternative for essays",
    description: "Side-by-side look at privacy, allowances, and sentence-pair checking for student drafts.",
  },
  {
    href: "/free-paraphrasing-tool-ahrefs/",
    label: "Free paraphrasing tool vs Ahrefs",
    description: "Compare Ahrefs' hosted web paraphraser with a local browser paraphraser built for essays.",
  },
];

function normalizePath(path?: string | null): string {
  const cleaned = (path ?? "").split(/[?#]/)[0].replace(/\/+$/, "");
  return cleaned || "/";
}

function NavLinks({ config, className }: { config: SiteConfig; className?: string }) {
  const pathname = usePathname();
  const here = (currentPath?: string) => normalizePath(currentPath ?? pathname);
  return (
    <>
      {config.nav.map((link) => {
        const target = normalizePath(link.href);
        return (
          <a
            key={link.href}
            href={link.href}
            className={className}
            aria-current={here() === target ? "page" : undefined}
          >
            {link.label}
          </a>
        );
      })}
    </>
  );
}

export function SiteHeader({ config, currentPath }: Props) {
  const pathname = usePathname();
  const t = uiStringsFor(config.language);
  const contactCurrent = normalizePath(currentPath ?? pathname) === "/contact";
  return (
    <Header
      brand={<Brand name={t.footerWordmark} logo={config.brandLogo} />}
      links={<NavLinks config={config} />}
      actions={<a className="ss-header-contact" href="/contact/" aria-current={contactCurrent ? "page" : undefined}>{t.navContact}</a>}
      menuLabel={t.menuLabel}
    />
  );
}

function RelatedGuidesNav({ config, activePath }: { config: SiteConfig; activePath: string }) {
  if (!GUIDE_COMPARISON_PATHS.has(activePath)) return null;
  const availablePaths = new Set((config.routes ?? []).map((route) => normalizePath(route.path)));
  const links = RELATED_GUIDE_LINKS.filter(
    (link) => normalizePath(link.href) !== activePath && availablePaths.has(normalizePath(link.href)),
  );
  if (!links.length) return null;
  return (
    <div className="ss-container" style={{ marginTop: "2rem", marginBottom: "2rem" }}>
      <aside
        aria-labelledby="related-guides-heading"
        style={{
          background: "var(--surface, #ffffff)",
          border: "1px solid var(--line, #b6c1d6)",
          borderRadius: "var(--radius, 14px)",
          padding: "1.5rem",
        }}
      >
        <h2 id="related-guides-heading" style={{ marginTop: 0, marginBottom: "1rem", fontSize: "1.25rem" }}>
          Related guides and comparisons
        </h2>
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "1rem",
          }}
        >
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} style={{ fontWeight: 600, textDecoration: "underline" }}>
                {link.label}
              </a>
              <p style={{ margin: "0.35rem 0 0", color: "var(--muted, #5a6175)", fontSize: "0.95rem" }}>
                {link.description}
              </p>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  return (
    <Footer smallprint={<span>{config.footerNote}</span>}>
      {(config.footerGroups ?? []).map((group) => (
        <div className="site-footer-col" key={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="site-footer-credit">
        {t.footerCredit}{" "}
        <a href="https://shipsite.ai" rel="noopener">
          ShipSite
        </a>
      </p>
    </Footer>
  );
}

/** The page shell every route shares: skip link, header, one main, footer. */
export function Chrome({ config, currentPath, children }: Props & { children: ReactNode }) {
  const pathname = usePathname();
  const t = uiStringsFor(config.language);
  const activePath = normalizePath(currentPath ?? pathname);
  return (
    <>
      <AnalyticsLoader />
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config} currentPath={currentPath ?? pathname} />
      <main id="main">
        {children}
        <RelatedGuidesNav config={config} activePath={activePath} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
