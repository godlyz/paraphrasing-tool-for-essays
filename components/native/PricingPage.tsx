import { Chrome } from "@/components/site/SiteChrome";
import { RenderSections, PageLead } from "@/components/site/Sections";
import { PricingPlans, type PlanRow } from "@/components/site/PricingPlans";
import { inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/** The pricing page: the three plans side by side, then what separates them, then billing questions. */
export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const planSection = content.sections.find((s) => s.id === "plans");
  const comparison = content.sections.find((s) => s.id === "comparison");
  const table = comparison?.table;
  // Each plan's list comes from the comparison table's own cells, so card and table never disagree.
  const rowFor = (column: number) => (table?.rows ?? []).map((r) => `${r.cells[0]}: ${r.cells[column] ?? ""}`);
  const plans: PlanRow[] = [
    { id: "free", name: table?.columns[0] ?? "Free", month: "$0", year: "$0", yearlyTerms: "$0", features: rowFor(0) },
    { id: "pro", name: table?.columns[1] ?? "Pro", month: "$9.99", year: "$8.33", yearlyTerms: "$99.99", features: rowFor(1) },
    { id: "proplus", name: table?.columns[2] ?? "Pro+", month: "$17.99", year: "$14.99", yearlyTerms: "$179.88", features: rowFor(2) },
  ];
  return (
    <Chrome config={config}>
      <div className="ss-container">
        <PageLead h1={content.h1} text={content.heroText} />
        {planSection ? (
          <section id="plans" className="ss-section site-plans-section" aria-labelledby="plans-h">
            <h2 id="plans-h">{planSection.title}</h2>
            <p>{inline(planSection.body)}</p>
            <PricingPlans t={t} plans={plans} notOnSale={t.pricingNotOnSale} tryLabel={t.pricingTryFree} />
          </section>
        ) : null}
        <div className="site-comparison" id={comparison?.id}>
        <RenderSections content={{ ...content, sections: content.sections.filter((s) => s.id !== "plans") }} closing={null} faqTitle={t.faqTitle} unanchored={comparison ? [comparison.id] : []} />
        </div>
        <p className="site-back"><a className="ss-btn ss-btn-primary" href="/#tool">{t.pricingTryFree}</a></p>
      </div>
    </Chrome>
  );
}
