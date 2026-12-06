"use client";

// The site's chrome: one header (logo left, nav grouped, action right) and one
// footer (brand, link groups, smallprint). Both are styled entirely in the
// site's own stylesheet; the config in lib/site-config.json lists the pages so
// the nav and the footer always match what the site publishes.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import { siteConfig, type SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

const fallbackConfig = siteConfig;

function isActive(currentPath: string | undefined, href: string): boolean {
  const path = currentPath ?? "/";
  if (href === "/") return path === "/";
  return path === href || path.startsWith(href.replace(/\/$/, "") + "/");
}

export function SiteHeader({
  config = fallbackConfig,
  currentPath,
}: {
  config?: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname() || currentPath || "/";
  const [open, setOpen] = useState(false);
  const strings = uiStringsFor(config.language);
  const nav = config.nav;

  return (
    <header className="site-header">
      <div className="container site-header-row">
        <Link href="/" className="brand" aria-label={strings.homeLinkLabel}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width={28} height={28} className="brand-logo" />
          ) : null}
          <span className="brand-word">{config.brandName}</span>
        </Link>
        <nav className="site-nav" aria-label={strings.headerNavLabel}>
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="site-nav-link"
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="site-header-end">
          <button
            type="button"
            className="menu-button"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? strings.menuClose : strings.menuOpen}
          </button>
        </div>
      </div>
      {/* The drawer stays in the DOM (hidden while closed) so assistive tech
          and the mobile-nav contract can always find it by its id. */}
      <nav id="site-menu" className="site-menu mobile-nav" aria-label={strings.headerNavLabel} hidden={!open}>
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="site-menu-link"
            aria-current={isActive(pathname, item.href) ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter({ config = fallbackConfig }: { config?: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link href="/" className="brand" aria-label={strings.homeLinkLabel}>
            {config.brandLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={config.brandLogo} alt="" width={28} height={28} className="brand-logo" />
            ) : null}
            <span className="brand-word">{config.brandName}</span>
          </Link>
          <p className="footer-note">{config.footerNote}</p>
        </div>
        {(config.footerGroups ?? []).map((group) => (
          <div className="footer-group" key={group.title}>
            <p className="footer-group-title">{group.title}</p>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container footer-small">
        <p>© {new Date().getFullYear()} {config.brandName}</p>
      </div>
    </footer>
  );
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const strings = uiStringsFor(fallbackConfig.language);
  return (
    <>
      <a href="#main" className="skip-link">{strings.skipToContent}</a>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
