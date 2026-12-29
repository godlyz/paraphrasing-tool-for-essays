"use client";

import { useState, type FormEvent } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type Sent = { ok: true } | { ok: false; code: string };

export function ContactForm({ t }: { t: UiStrings }) {
  const [status, setStatus] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim();
    const message = String(data.get("message") || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setStatus({ ok: false, code: "email" });
    if (message.length < 10) return setStatus({ ok: false, code: "message" });
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") || "").trim(),
          email,
          subject: String(data.get("subject") || ""),
          message,
          path: window.location.pathname,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { stored?: boolean };
      if (res.ok && body.stored !== false) {
        form.reset();
        setStatus({ ok: true });
      } else {
        setStatus({ ok: false, code: res.status === 429 ? "rate" : "error" });
      }
    } catch {
      setStatus({ ok: false, code: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="site-form" data-shipsite-contact onSubmit={submit} noValidate>
      <div className="site-form-row">
        <label>
          <span>{t.contactNameLabel}</span>
          <input name="name" autoComplete="name" placeholder={t.contactNamePlaceholder} />
        </label>
        <label>
          <span>{t.contactEmailLabel}</span>
          <input type="email" name="email" autoComplete="email" required placeholder={t.contactEmailPlaceholder} aria-invalid={status && !status.ok && status.code === "email" ? true : undefined} />
        </label>
      </div>
      <label>
        <span>{t.contactSubjectLabel}</span>
        <select name="subject">
          <option value="tool">{t.contactSubjectTool}</option>
          <option value="billing">{t.contactSubjectBilling}</option>
          <option value="other">{t.contactSubjectOther}</option>
        </select>
      </label>
      <label>
        <span>{t.contactMessageLabel}</span>
        <textarea name="message" rows={7} required minLength={10} placeholder={t.contactMessagePlaceholder} aria-invalid={status && !status.ok && status.code === "message" ? true : undefined} />
      </label>
      <div className="site-form-actions">
        <button className="ss-btn ss-btn-primary" type="submit" aria-busy={busy} disabled={busy}>
          {busy ? t.contactSending : t.contactSend}
        </button>
      </div>
      <p className="site-form-status" data-shipsite-status role="status" aria-live="polite">
        {status === null
          ? ""
          : status.ok
            ? t.contactSent
            : status.code === "email"
              ? t.contactInvalidEmail
              : status.code === "message"
                ? t.contactInvalidMessage
                : status.code === "rate"
                  ? t.contactRate
                  : t.contactError}
      </p>
    </form>
  );
}
