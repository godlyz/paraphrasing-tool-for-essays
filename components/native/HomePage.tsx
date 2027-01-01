"use client";

import { Fragment, useState } from "react";
import { HeroTool } from "@/components/Layout";
import { Chrome } from "@/components/site/SiteChrome";
import { ParaphraseTool } from "@/components/site/ParaphraseTool";
import { PageLead, RenderSections } from "@/components/site/Sections";
import { inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

type Phase = "idle" | "working" | "success" | "error";

/** The tool page: the tool alone on the first screen, then the approved sections in order, ending back at the tool. */
export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [phase, setPhase] = useState<Phase>("idle");
  return (
    <Chrome config={config}>
      <section data-capability="paraphrase-essay-paragraph" data-operation="tool-spec" data-tool="paraphrase-essay-paragraph" data-state={phase} id="tool">
        <HeroTool title={content.h1} className="site-tool-card">
          <ParaphraseTool t={t} onPhase={setPhase} />
        </HeroTool>
      </section>
      <div className="ss-hero-intro site-answer">
        <p>{inline(content.heroText)}</p>
        <p className="site-ctas">
          {(content.ctas ?? []).map((cta) => (
            <Fragment key={cta.label}>
              <a className="site-link" href={cta.href}>
                {cta.label}
              </a>{" "}
            </Fragment>
          ))}
        </p>
      </div>
      <RenderSections content={content} closing={{ href: "#tool", label: t.backToTool }} faqTitle={t.faqTitle} />
    </Chrome>
  );
}
