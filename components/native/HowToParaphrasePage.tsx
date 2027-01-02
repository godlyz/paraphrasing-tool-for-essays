import { Chrome } from "@/components/site/SiteChrome";
import { inline } from "@/components/Layout";
import { RenderSections } from "@/components/site/Sections";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/**
 * The guide page: how to paraphrase without plagiarizing. The approved copy in
 * content/how-to-paraphrase-in-an-essay.json renders verbatim. The hero text
 * sits once in the main prose under the h1 (not in the page header), each
 * section keeps its stable id from the content file, and the page closes back
 * at the tool.
 */
export default function HowToParaphrasePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return (
    <Chrome config={config}>
      <div className="ss-container">
        <header className="ss-page-head">
          <h1>{content.h1}</h1>
        </header>
        <p className="site-hero-body">{inline(content.heroText)}</p>
        <p className="site-ctas">
          {(content.ctas ?? []).map((cta) => (
            <a
              key={cta.label}
              className={cta.primary ? "ss-btn ss-btn-primary" : "ss-btn"}
              href={cta.href}
            >
              {cta.label}
            </a>
          ))}
        </p>
      </div>
      <RenderSections content={content} closing={{ href: "/#tool", label: t.backToTool }} faqTitle={t.faqTitle} />
    </Chrome>
  );
}
