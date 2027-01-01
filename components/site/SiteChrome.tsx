"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Brand, Footer, Header } from "@/components/Layout";
import { AnalyticsLoader } from "@/components/site/AnalyticsLoader";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

type Props = { config: SiteConfig; currentPath?: string };

function NavLinks({ config, className }: { config: SiteConfig; className?: string }) {
  const pathname = usePathname();
  const here = (currentPath?: string) => (currentPath ?? pathname ?? "").replace(/\/$/, "") || "/";
  return (
    <>
      {config.nav.map((link) => {
        const target = link.href.replace(/\/$/, "") || "/";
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
  const t = uiStringsFor(config.language);
  return (
    <Header
      brand={<Brand name={t.footerWordmark} logo={config.brandLogo} />}
      links={<NavLinks config={config} />}
      actions={<a className="ss-header-contact" href="/contact/" aria-current={((currentPath ?? "").replace(/\/$/, "")) === "/contact" ? "page" : undefined}>{t.navContact}</a>}
      menuLabel={t.menuLabel}
    />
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
  const t = uiStringsFor(config.language);
  return (
    <>
      <AnalyticsLoader />
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config} currentPath={currentPath} />
      <main id="main">{children}</main>
      <SiteFooter config={config} />
    </>
  );
}
