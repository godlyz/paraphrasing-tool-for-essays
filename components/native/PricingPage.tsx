import { Chrome } from "@/components/site/SiteChrome";
import { RenderSections, PageLead, RenderTable, Section } from "@/components/site/Sections";
import { Faq } from "@/components/Layout";
import { PricingPlans, type PlanRow } from "@/components/site/PricingPlans";
import { inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/** The pricing page: the three plans side by side, then what separates them, then billing questions. */
export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const planSection = content.sections.find((s) => s.id === "plans");
  const comparison = content.sections.find((s) => s.id === "comparison");
  const faqSection = content.sections.find((s) => s.id === "faq");
  const table = comparison?.table;
  // Each plan's list comes from the comparison table's own cells, so card and table never disagree.
  // The table's first column names the row; the plan values start at the second cell.
  const rowFor = (column: number) => (table?.rows ?? []).map((r) => `${r.cells[0]}: ${r.cells[column + 1] ?? ""}`);
  const planNames = table?.columns.slice(1);
  const plans: PlanRow[] = [
    { id: "free", name: planNames?.[0] ?? "Free", month: "$0", year: "$0", yearlyTerms: "$0", features: rowFor(0) },
    { id: "pro", name: planNames?.[1] ?? "Pro", month: "$9.99", year: "$8.33", yearlyTerms: "$99.99", features: rowFor(1) },
    { id: "proplus", name: planNames?.[2] ?? "Pro+", month: "$17.99", year: "$14.99", yearlyTerms: "$179.88", features: rowFor(2) },
  ];
  const rest = content.sections.filter((s) => s.id !== "plans" && s.id !== "comparison" && s.id !== "faq");
  return (
    <Chrome config={config}>
      <PageLead h1={content.h1} text={content.heroText} />
      {planSection ? (
        <Section id="plans" title={planSection.title} lead={inline(planSection.body)} className="site-plans-section">
          <PricingPlans t={t} plans={plans} notOnSale={t.pricingNotOnSale} tryLabel={t.pricingTryFree} />
        </Section>
      ) : null}
      {comparison ? (
        <Section id={comparison.id} title={comparison.title} lead={inline(comparison.body)}>
          {comparison.table ? <RenderTable table={comparison.table} /> : null}
        </Section>
      ) : null}
      {faqSection && content.faq?.length ? (
        <Section id="faq" title={faqSection.title} lead={inline(faqSection.body)}>
          <Faq items={content.faq.map((f) => ({ question: f.question, answer: inline(f.answer) }))} />
        </Section>
      ) : null}
      <RenderSections
        content={{ ...content, sections: rest, faq: undefined }}
        closing={{ href: "/#tool", label: t.pricingTryFree }}
        faqTitle={t.faqTitle}
      />
    </Chrome>
  );
}
