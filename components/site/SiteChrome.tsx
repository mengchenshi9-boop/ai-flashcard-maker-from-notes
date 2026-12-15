"use client";

import { usePathname } from "next/navigation";
import type { siteConfig } from "@/lib/site-config";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { PageViewTracker } from "./PageViewTracker";
import { SiteEvents } from "@/components/SiteEvents";
import { AccountArea } from "../AccountArea";

// The shared chrome: the header every page opens under (transparent, because
// every page opens on the ink-blue stage) and the ink-blue footer. This module
// runs on the client — SiteHeader reads the current path with usePathname, so
// aria-current never depends on a page passing currentPath in — so it takes
// lib/site-config only as a type and receives every value (brand logo, nav,
// footer groups, smallprint) through props; the words the chrome itself writes
// come from lib/ui-strings.ts.

type SiteConfig = typeof siteConfig;

export function SkipLink({ label }: { label?: string }) {
  const text = label ?? uiStringsFor("en").skipToContent;
  return (
    <a className="skip-link" href="#main">
      {text}
    </a>
  );
}

function BrandMark({ className }: { className?: string }) {
  // The brand mark: a magenta card with yellow highlight lines, drawn in code.
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M16 9H43L55 22V46A9 9 0 0 1 46 55H16A9 9 0 0 1 7 46V18A9 9 0 0 1 16 9Z" fill="var(--accent)" />
      <rect x="15" y="20" width="22" height="4.5" rx="2.25" fill="var(--highlight)" />
      <rect x="15" y="27.5" width="30" height="4.5" rx="2.25" fill="var(--highlight)" />
      <rect x="15" y="36" width="34" height="8" rx="4" fill="var(--highlight)" />
    </svg>
  );
}

function BrandLogo({ config }: { config: SiteConfig }) {
  // The brand mark file (config.brandLogo) when the config carries one; the
  // code-drawn mark otherwise. Decorative either way: the wordmark beside it
  // is the name.
  if (config.brandLogo) {
    return <img className="brand-logo" src={config.brandLogo} alt="" aria-hidden="true" width={32} height={32} />;
  }
  return <BrandMark />;
}

export function SiteHeader({ config, route }: { config: SiteConfig; route?: { path: string } }) {
  const strings = uiStringsFor(config.language);
  const pathname = usePathname();
  const currentPath = pathname ?? route?.path ?? "/";
  const planNames: Record<string, string> = {
    free: strings.planNameFree,
    pro: strings.planNamePro,
    "pro-annual": strings.planNameProYearly,
    studio: strings.planNameStudio,
    "studio-annual": strings.planNameStudioYearly,
  };
  const accountLabels = {
    signIn: strings.signIn,
    comingSoon: strings.accountComingSoon,
    signOut: strings.accountSignOut,
    manage: strings.managePlan,
    upgrade: strings.accountUpgrade,
    account: strings.accountLabel,
    plan: (name: string) => formatMessage(strings.accountPlanLine, { plan: name }),
  };
  return (
    <header className="site-header">
      <div className="container site-header-row">
        <a className="brand" href="/" aria-label={`${config.brandName} — home`}>
          <BrandLogo config={config} />
          <span>{strings.brandWordmark}</span>
        </a>
        <nav className="site-nav" aria-label={strings.headerNavLabel}>
          {config.nav.map((item) => {
            const isCurrent = item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href);
            return (
              <a key={item.href} href={item.href} aria-current={isCurrent ? "page" : undefined}>
                {item.label}
              </a>
            );
          })}
          {(config.navGroups ?? []).map((group) => {
            const groupCurrent = group.items.some((item) =>
              item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href)
            );
            return (
              <details className="nav-menu" key={group.label}>
                <summary aria-current={groupCurrent ? "true" : undefined}>
                  {group.label}
                  <svg className="nav-caret" viewBox="0 0 12 8" aria-hidden="true" focusable="false">
                    <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </summary>
                <div className="nav-menu-panel">
                  {group.items.map((item) => {
                    const isCurrent = item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href);
                    return (
                      <a key={item.href} href={item.href} aria-current={isCurrent ? "page" : undefined}>
                        {item.label}
                      </a>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </nav>
        <AccountArea layout="menu" labels={accountLabels} planName={(id) => planNames[id] ?? id} />
        <details className="mobile-nav">
          <summary>{strings.menuLabel}</summary>
          <div className="mobile-nav-panel">
            {config.nav.map((item) => {
              const isCurrent = item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href);
              return (
                <a key={item.href} href={item.href} aria-current={isCurrent ? "page" : undefined}>
                  {item.label}
                </a>
              );
            })}
            {(config.navGroups ?? []).map((group) => (
              <div className="mobile-nav-group" key={group.label}>
                <span className="mobile-nav-group-title">{group.label}</span>
                {group.items.map((item) => (
                  <a key={item.href} href={item.href}>
                    {item.label}
                  </a>
                ))}
              </div>
            ))}
            <AccountArea layout="list" labels={accountLabels} planName={(id) => planNames[id] ?? id} />
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const strings = uiStringsFor(config.language);
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <span className="brand">
              <BrandLogo config={config} />
              <span>{strings.brandWordmark}</span>
            </span>
          </div>
          <nav className="footer-groups" aria-label={strings.footerNavLabel}>
            {(config.footerGroups ?? []).map((group) => (
              <div className="footer-group" key={group.title}>
                <h3>{group.title}</h3>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.href + link.label}>
                      <a href={link.href}>{link.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="footer-small">{config.footerNote}</p>
        <p className="footer-small footer-attrib">
          Made with{" "}
          <a href="https://shipsite.ai" rel="noopener noreferrer">
            ShipSite.ai
          </a>
        </p>
      </div>
      <PageViewTracker />
      <SiteEvents />
    </footer>
  );
}
