import type { ReactNode } from "react";
import { Closing, Faq, Points, Section, inline } from "@/components/Layout";
import type { PageContent, PageSection } from "@/lib/content";
import type { UiStrings } from "@/lib/ui-strings";

export function RenderTable({ table }: { table: NonNullable<PageSection["table"]> }) {
  // The first cell names the row, so it renders as a row header. Only rows that
  // carry one cell more than the column list (label column not named in the
  // header) get a blank lead header cell. A header whose first column is an
  // unnamed "" lead behaves the same way.
  const blankNamed = table.columns[0]?.trim() === "";
  const rowLabelled = blankNamed || table.rows.some((r) => r.cells.length >= table.columns.length);
  const blankLead = blankNamed || table.rows.some((r) => r.cells.length === table.columns.length + 1);
  return (
    <div className="ss-scroll">
      <table>
        {table.caption ? <caption>{inline(table.caption)}</caption> : null}
        <thead>
          <tr>
            {blankLead ? <th scope="col" aria-hidden="true" /> : null}
            {(blankNamed ? table.columns.slice(1) : table.columns).map((c) => (
              <th key={c} scope="col">
                {inline(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.cells.map((cell, j) =>
                j === 0 && rowLabelled ? (
                  <th key={j} scope="row">
                    {inline(cell)}
                  </th>
                ) : (
                  <td key={j}>{inline(cell)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {table.lastCheckedAt ? (
        <p className="site-table-date">
          <time dateTime={table.lastCheckedAt}>{inline(table.lastCheckedAt)}</time>
        </p>
      ) : null}
    </div>
  );
}

/** The page's sections in their approved order. The last one ends on the tool's own verb. */
export function RenderSections({ content, closing, faqTitle, unanchored = [] }: { content: PageContent; closing: { href: string; label: string } | null; faqTitle: string; unanchored?: string[] }) {
  const sections = content.sections;
  // The closing must stay the page's end: when the FAQ renders after the
  // sections, the back-to-tool action moves below the FAQ.
  const appendFaq = Boolean(!sections.some((s) => s.id === "faq") && content.faq?.length);
  const last = closing && !appendFaq ? sections.length - 1 : -2;
  const faq = content.faq ?? [];
  return (
    <>
      {sections.map((section, index) => (
        <Section key={section.id} id={unanchored.includes(section.id) ? undefined : section.id} title={section.title} lead={inline(section.body)} band={index % 2 === 1} level={section.id === "faq" ? 2 : undefined}>
          {section.steps?.length ? <Points ordered items={section.steps.map((s) => ({ title: s.title, text: inline(s.body) }))} /> : section.items?.length ? <Points items={section.items.map((s) => ({ title: s.title, text: inline(s.body) }))} /> : null}
          {section.table ? <RenderTable table={section.table} /> : null}
          {section.image ? (
            <figure className="site-figure">
              <img src={section.image.src} alt={section.image.alt} loading="lazy" />
              {section.image.caption ? <figcaption>{inline(section.image.caption)}</figcaption> : null}
            </figure>
          ) : null}
          {index === last ? (
            <div className="site-back">
              <a className="ss-btn ss-btn-primary" href={closing!.href}>
                {closing!.label}
              </a>
            </div>
          ) : null}
        </Section>
      ))}
      {appendFaq && content.faq?.length ? (
        <Section id="faq" title={faqTitle}>
          <Faq items={content.faq.map((f) => ({ question: f.question, answer: inline(f.answer) }))} />
        </Section>
      ) : null}
      {appendFaq && closing ? (
        <div className="site-back">
          <a className="ss-btn ss-btn-primary" href={closing.href}>
            {closing.label}
          </a>
        </div>
      ) : null}
    </>
  );
}

export function PageLead({ h1, text, children }: { h1: string; text: string; children?: ReactNode }) {
  return (
    <header className="ss-page-head">
      <h1>{h1}</h1>
      <p>{inline(text)}</p>
      {children}
    </header>
  );
}

export function LegalBody({ content, t }: { content: PageContent; t: UiStrings }) {
  return (
    <article className="site-legal">
      <PageLead h1={content.h1} text={content.heroText} />
      {content.sections.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-h`}>
          <h2 id={`${section.id}-h`}>{section.title}</h2>
          {section.body.split(/\n\s*\n/).map((p, i) => (
            <p key={i}>{inline(p)}</p>
          ))}
          {section.items?.length ? (
            <ul>
              {section.items.map((item) => (
                <li key={item.title}>
                  {item.title ? <strong>{item.title}. </strong> : null}
                  {inline(item.body)}
                </li>
              ))}
            </ul>
          ) : null}
          {section.table ? <RenderTable table={section.table} /> : null}
        </section>
      ))}
    </article>
  );
}

export { Closing };
