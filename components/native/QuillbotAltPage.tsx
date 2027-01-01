"use client";

import { useState } from "react";
import { HeroTool } from "@/components/Layout";
import { Chrome } from "@/components/site/SiteChrome";
import { ParaphraseTool } from "@/components/site/ParaphraseTool";
import { PageLead, RenderSections } from "@/components/site/Sections";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

type Phase = "idle" | "working" | "success" | "error";

/**
 * The free QuillBot alternative page: the lead states the difference (no sign-up,
 * on-device, sentence pairs), the same tool sits right below, and the sections
 * end back at it. The paid options stay on the pricing page.
 */
export default function QuillbotAltPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [phase, setPhase] = useState<Phase>("idle");
  return (
    <Chrome config={config}>
      <div className="ss-container">
        <PageLead h1={content.h1} text={content.heroText} />
        <p className="site-ctas">
          {(content.ctas ?? []).map((cta) => (
            <a key={cta.label} className="ss-btn ss-btn-primary" href={cta.href}>
              {cta.label}
            </a>
          ))}
        </p>
      </div>
      <section data-capability="paraphrase-essay-paragraph" data-operation="tool-spec" data-tool="paraphrase-essay-paragraph" data-state={phase} id="tool">
        <HeroTool className="site-tool-card" title="Try the free paraphraser">
          <ParaphraseTool t={t} onPhase={setPhase} />
        </HeroTool>
      </section>
      <RenderSections content={content} closing={{ href: "#tool", label: "Paste your paragraph first" }} faqTitle={t.faqTitle} />
    </Chrome>
  );
}
