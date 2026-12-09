"use client";

// /account/: the signed-in visitor's plan and cloud-generation allowance.
// The account state comes from useAccount (the same read the header shares);
// this page renders no invented data: while signed out it points at sign-in,
// and the plan line only appears once /api/auth/me has answered.

import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { useAccount, type Account } from "@/components/AccountArea";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong, SITE_LAST_UPDATED } from "../../lib/dates";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";

type Section = PageContent["sections"][number];

// Cloud generations per month, from the pricing contract (backend/api.mjs
// TIER_LIMITS): free 0 — the free plan drafts on your own device — pro 100,
// studio 500; studio-annual meters 450 to keep the yearly average at 500.
const PLAN_ALLOWANCE: Record<string, string> = {
  free: "No cloud generations — your cards are drafted on your own device",
  pro: "100 cloud generations a month",
  "pro-annual": "100 cloud generations a month",
  studio: "500 cloud generations a month",
  "studio-annual": "450 cloud generations a month",
};

function planName(plan: string): string {
  const names: Record<string, string> = {
    free: "Free",
    pro: "Pro",
    "pro-annual": "Pro (annual)",
    studio: "Studio",
    "studio-annual": "Studio (annual)",
  };
  return names[plan] ?? plan;
}

function AccountPlanCard({ account, strings }: { account: Account; strings: ReturnType<typeof uiStringsFor> }) {
  if (account.status === "loading") {
    return (
      <div className="account-card" data-testid="account-loading">
        <p className="section-body">{strings.accountLoading}</p>
      </div>
    );
  }
  if (account.status === "signed-out") {
    return (
      <div className="account-card" data-testid="account-signed-out">
        <p className="section-body">{strings.accountSignedOut}</p>
        <p>
          {account.signInReady ? (
            <a className="btn btn--primary" href="/api/auth/google/start?returnTo=%2Faccount%2F" data-shipsite-google-login>
              {strings.signIn}
            </a>
          ) : (
            <button className="btn btn--primary" type="button" disabled>
              {strings.signInComingSoon}
            </button>
          )}
        </p>
      </div>
    );
  }
  const allowance = PLAN_ALLOWANCE[account.plan] ?? PLAN_ALLOWANCE.free;
  return (
    <div className="account-card" data-testid="account-signed-in" data-shipsite-account data-shipsite-plan={account.plan}>
      <p className="section-body">
        <strong>{planName(account.plan)}</strong>
        {account.user.name ? <> — {account.user.name}</> : <> — {account.user.email}</>}
      </p>
      <p className="section-body">{allowance}.</p>
      <p>
        {account.plan === "free" ? (
          <a className="btn btn--primary" href="/pricing/">
            {strings.upgrade}
          </a>
        ) : (
          <a className="btn btn--primary" href="/api/pay/portal">
            {strings.manage}
          </a>
        )}
      </p>
    </div>
  );
}

function CopySection({ section }: { section: Section }) {
  const items = section.items ?? [];
  return (
    <section className="section" id={section.id} key={section.id}>
      <div className="container">
        <div className="section-copy">
          <h2>{renderCopy(section.title)}</h2>
          {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
          {items.map((item) => (
            <div key={item.title}>
              <h3>{renderCopy(item.title)}</h3>
              <p className="section-body">{renderCopy(item.body)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function AccountPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const strings = uiStringsFor(config.language);
  const account = useAccount();
  const primaryCta = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const quietCtas = content.ctas.filter((cta) => cta !== primaryCta);
  const updated = route.lastModified ?? SITE_LAST_UPDATED;

  return (
    <>
      <SkipLink />
      <div className="stage-wrap">
        <SiteHeader config={config} route={{ path: "/account/" }} />
        <main id="main">
          <div className="stage-pad">
            <div className="container doc-head">
              <h1 className="doc-h1">{renderCopy(content.h1)}</h1>
              <p className="lede lede--doc">{renderCopy(content.heroText)}</p>
            </div>
          </div>
          <div className="page-body">
            <section className="section" id="plan">
              <div className="container">
                <div className="section-copy">
                  <h2>{strings.accountPlanHeading}</h2>
                </div>
                <AccountPlanCard account={account} strings={strings} />
              </div>
            </section>
            {content.sections.map((section) => (
              <CopySection section={section} key={section.id} />
            ))}
            <section className="section section--cta">
              <div className="container">
                <div className="cta-row">
                  {primaryCta && (
                    <a className="btn btn--primary" href={primaryCta.href}>
                      {renderCopy(primaryCta.label)}
                    </a>
                  )}
                  {quietCtas.map((cta) => (
                    <a className="link-quiet" href={cta.href} key={cta.href}>
                      {renderCopy(cta.label)}
                    </a>
                  ))}
                </div>
                <p className="page-updated">
                  {strings.pageUpdatedLabel}{" "}
                  <time dateTime={updated}>{formatDateLong(updated)}</time>
                </p>
              </div>
            </section>
          </div>
        </main>
        <SiteFooter config={config} />
      </div>
    </>
  );
}
