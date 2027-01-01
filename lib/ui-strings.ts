// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and QA reports on that locale's pages.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // The tool: inputs
  toolLabel: "Paraphrasing tool",
  toolEssayLabel: "Essay text",
  toolEssayPlaceholder: "Paste a paragraph from your essay (up to 500 words)",
  toolEssayHint: "Up to 500 words. The text stays on this device.",
  toolToneLabel: "Tone",
  toolToneAcademic: "Academic",
  toolToneFormal: "Formal",
  toolToneConcise: "Concise",
  toolWordCount: "{count} words",
  // The tool: the one primary button through its states
  toolStart: "Paraphrase",
  toolStartNotReady: "Paste your paragraph first",
  toolStop: "Stop",
  toolStopBusy: "Stopping",
  // The tool: working
  toolDownloadLine: "First run downloads the writing model, about 800 MB. It is kept by your browser, so later runs start at once.",
  toolDownloading: "Downloading the writing model: {done} of {total}",
  toolLoading: "Starting the writing model",
  toolFallback: "This browser could not start the fast model, so the smaller one is being loaded instead.",
  toolRewriting: "Rewriting sentence {done} of {total}",
  toolWriting: "Rewriting sentence {done} of {total} — {count} words written",
  toolRewritingSome: "Rewriting your sentences",
  // The tool: result
  toolResultLabel: "Paraphrased sentences beside their originals",
  toolOriginal: "Original",
  toolRewrite: "Paraphrased",
  toolChangedLegend: "Underlined words are the ones that changed.",
  toolCopy: "Copy result",
  toolCopied: "Copied",
  toolCopyFailed: "Copy failed. Select the paraphrased text and copy it by hand.",
  toolDownload: "Download .txt",
  // The tool: errors
  toolErrorTooLong: "This paragraph is {count} words, over the 500 words the free tool rewrites. Cut it to 500 words or fewer and press Paraphrase again.",
  toolErrorEmpty: "Paste a paragraph of at least one sentence.",
  toolErrorModel: "The writing model could not be downloaded. Check your connection and press Paraphrase to try again. Your text is still here.",
  toolErrorRun: "The rewrite stopped before it finished. Your text is still here: press Paraphrase to run it again.",
  toolStopped: "Stopped. Your text is still here.",
  // Sample
  sampleLabel: "Sample paragraph",
  sampleTry: "Use this sample",
  sampleUndo: "Clear the sample",
  sampleCaption: "The sample is two sentences a student might paste. The result is the tool's real output for the Academic tone.",
  // Chrome
  menuLabel: "Menu",
  closeMenu: "Close menu",
  skipToContent: "Skip to content",
  footerNavLabel: "Site pages",
  footerWordmark: "Paraphrasing Tool for Essays",
  freePlanNote: "Free plan: no sign-up, no payments.",
  // Contact form
  contactNameLabel: "Your name",
  contactNamePlaceholder: "Alex Rivera",
  contactEmailLabel: "Your email",
  contactEmailPlaceholder: "you@example.edu",
  contactSubjectLabel: "What is it about?",
  contactSubjectPlaceholder: "A problem with the tool",
  contactSubjectTool: "A problem with the tool",
  contactSubjectBilling: "Payments or plans",
  contactSubjectOther: "Something else",
  contactMessageLabel: "Message",
  contactMessagePlaceholder: "What happened, and what did you expect? Paste any error text.",
  contactSend: "Send message",
  contactSending: "Sending",
  contactSent: "Your message was stored. We reply to the email you gave, usually within two working days.",
  contactInvalidEmail: "Enter an email address we can reply to.",
  contactInvalidMessage: "Write a message of at least 10 characters.",
  contactError: "The message was not stored. Check your connection and press Send again.",
  contactRate: "Too many messages in a row. Wait a minute and try again.",
  // Pricing page
  pricingMonthly: "Monthly",
  pricingYearly: "Yearly",
  pricingSave: "Save 17%",
  pricingPerMonth: "/month",
  pricingPerYear: "/year",
  pricingBilledYearly: "Billed {amount} once a year",
  pricingFreeForever: "Free, no sign-up",
  pricingFeatureUnavailable: "Not on sale yet",
  navContact: "Contact",
  footerCredit: "Made with",
  backToTool: "Paraphrase a paragraph now",
  faqTitle: "Questions and answers",
  pricingNotOnSale: "Not on sale right now",
  pricingTryFree: "Use the free tool",
  pricingBillingLabel: "Billing period",
  contactTitle: "Send a message",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { count: "513" }) */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
