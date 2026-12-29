import { Chrome } from "@/components/site/SiteChrome";
import { LegalBody } from "@/components/site/Sections";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";
import type { ComponentType } from "react";

/** A legal page: the approved policy as one reading column, with a way back to the tool. */
function LegalPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return (
    <Chrome config={config}>
      <div className="ss-container">
        <LegalBody content={content} t={t} />
        <p className="site-back">
          <a className="site-link" href="/">
            {t.backToTool}
          </a>
        </p>
      </div>
    </Chrome>
  );
}

export const makeLegalPage = (): ComponentType<NativeRouteProps> => LegalPage;
export default LegalPage;
