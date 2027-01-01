import { Chrome } from "@/components/site/SiteChrome";
import type React from "react";
import { RenderSections, PageLead } from "@/components/site/Sections";
import { ContactForm } from "@/components/site/Forms";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/** The contact page: the form where the eye lands, with what to send beside and below it. */
export default function ContactPage({ content, config, route }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const lead = content.sections.find((s) => s.id === "what-to-include") ?? content.sections[0];
  const rest = content.sections.filter((s) => s !== lead);
  return (
    <Chrome config={config}>
      <div className="ss-container">
        <PageLead h1={content.h1} text={content.heroText} />
        {route?.lastModified ? (
          <p className="site-updated">
            Last updated: <time dateTime={route.lastModified}>{route.lastModified}</time>
          </p>
        ) : null}
        <div className="site-contact">
          <section className="ss-section" aria-labelledby="contact-form-h">
            <h2 id="contact-form-h">{t.contactTitle}</h2>
            <ContactForm t={t} />
          </section>
          {lead ? (
            <div className="site-contact-aside" id={lead.id}>
              <RenderSections content={{ ...content, sections: [lead] }} closing={null} faqTitle={t.faqTitle} unanchored={[lead.id]} />
            </div>
          ) : null}
        </div>
        <RenderSections content={{ ...content, sections: rest }} closing={{ href: "/#tool", label: t.backToTool }} faqTitle={t.faqTitle} />
      </div>
    </Chrome>
  );
}
