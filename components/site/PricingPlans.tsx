"use client";

import { useState, type ReactNode } from "react";
import { PlanCard } from "@/components/Layout";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

export type PlanRow = { id: string; name: ReactNode; month: string; year: string; yearlyTerms: string; features: string[] };

/** Monthly or yearly billing: the toggle switches which set of plan cards shows. */
export function PricingPlans({ t, plans, notOnSale, tryLabel }: {
  t: UiStrings; plans: PlanRow[]; notOnSale: string; tryLabel: string;
}) {
  const [period, setPeriod] = useState<"month" | "year">("month");
  return (
    <div className="site-plans" data-period={period}>
      <div className="site-seg" role="group" aria-label={t.pricingBillingLabel}>
        {(["month", "year"] as const).map((p) => (
          <button
            key={p}
            type="button"
            className="site-seg-btn"
            aria-pressed={period === p}
            onClick={() => setPeriod(p)}
          >
            {p === "month" ? t.pricingMonthly : t.pricingYearly}
          </button>
        ))}
      </div>
      <div className="site-plan-grid">
        {plans.map((plan) =>
          plan.id === "free" ? (
            <PlanCard key={plan.id} name={plan.name} price={plan.month} period={t.pricingPerMonth} terms={t.pricingFreeForever} features={plan.features}
              action={<a className="ss-btn site-btn-secondary" href="/#tool">{tryLabel}</a>} />
          ) : period === "month" ? (
            <PlanCard key={plan.id} name={plan.name} price={plan.month} period={t.pricingPerMonth} features={plan.features} />
          ) : (
            <PlanCard key={plan.id} name={plan.name} price={plan.year} period={t.pricingPerYear} terms={formatMessage(t.pricingBilledYearly, { amount: plan.yearlyTerms })} features={plan.features} />
          ),
        )}
      </div>
      {/* Both paid plans share one availability fact, so it is stated once here instead of on each card. */}
      <p className="site-plan-closed site-plan-note">{notOnSale}</p>
    </div>
  );
}
