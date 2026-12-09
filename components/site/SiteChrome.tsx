"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Header, Footer, type HeaderGroup } from "@/components/Layout";
import { siteConfig, normalizeRoutePath } from "@/lib/site-config";
import { AccountArea } from "@/components/AccountArea";

/**
 * The site's shared chrome: one header row and one footer, styled by the
 * design system in app/globals.css and components/Layout.tsx. Every page
 * renders both; the words come from lib/site-config.json (nav, footerGroups,
 * footerNote), never literals. The header marks the current page itself,
 * with usePathname, so each page needs no currentPath prop.
 */

export function BrandMark({ config }: { config?: typeof siteConfig }) {
  const { brandLogo, brandName } = config ?? siteConfig;
  return (
    <Link href="/" className="ss-brand" aria-label={brandName}>
      {brandLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="brand-logo" src={brandLogo} alt="" width={30} height={30} />
      ) : (
        <svg aria-hidden="true" width="30" height="30" viewBox="0 0 32 32" fill="none">
          <rect x="3" y="6" width="26" height="20" rx="2.5" fill="var(--accent)" />
          <rect x="7" y="11" width="18" height="2.4" rx="1.2" fill="var(--surface)" />
          <rect x="7" y="16" width="13" height="2.4" rx="1.2" fill="var(--surface)" opacity="0.7" />
          <rect x="7" y="21" width="8" height="2.4" rx="1.2" fill="var(--surface)" opacity="0.4" />
        </svg>
      )}
      <span className="ss-brand-name">{brandName}</span>
    </Link>
  );
}

export function SkipLink() {
  return (
    <a className="ss-skip" href="#main">
      Skip to content
    </a>
  );
}

export function SiteHeader({
  config = siteConfig,
  currentPath,
}: {
  config?: typeof siteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const here = normalizeRoutePath(currentPath ?? pathname ?? "/");
  const { brandLogo, brandName } = config;
  const links = config.nav.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      className="ss-header-link"
      aria-current={here !== "/" && normalizeRoutePath(item.href) === here ? "page" : undefined}
    >
      {item.label}
    </Link>
  ));
  const group: HeaderGroup | undefined = config.navGroups?.length
    ? {
        label: <span className="ss-header-link">{config.navGroups[0].label}</span>,
        links: config.navGroups[0].items.map((item) => (
          <Link key={item.href} href={item.href} className="ss-header-link">
            {item.label}
          </Link>
        )),
      }
    : undefined;
  const brand = (
    <Link href="/" className="ss-brand" aria-label={brandName}>
      {config.brandLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="brand-logo" src={config.brandLogo} alt="" width={30} height={30} />
      ) : (
        <BrandMark config={config} />
      )}
      <span className="ss-brand-name">{brandName}</span>
    </Link>
  );
  return (
    <Header
      brand={brand}
      links={links}
      group={group}
      actions={<AccountArea />}
      menuLabel="Menu"
    />
  );
}

export function SiteFooter({ config = siteConfig }: { config?: typeof siteConfig }) {
  const { footerGroups, footerNote, brandName } = config;
  return (
    <Footer
      smallprint={
        <>
          {footerNote ? <p>{footerNote}</p> : null}
          <p>© {new Date().getFullYear()} {brandName}</p>
        </>
      }
    >
      {(footerGroups ?? []).map((group) => (
        <div className="ss-footer-col" key={group.title}>
          <h2 className="ss-footer-title">{group.title}</h2>
          <ul className="ss-footer-links">
            {group.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="ss-footer-link">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}
