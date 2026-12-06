"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "../../lib/ui-strings";

export function ContactForm({ strings }: { strings: UiStrings }) {
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const message = String(data.get("message") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    if (!message) {
      setStatus(strings.contactStatusEmpty);
      return;
    }
    setSending(true);
    setStatus(strings.contactSending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, message }),
      });
      const json = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (response.ok && json.ok) {
        setStatus(strings.contactStatusOk);
        form.reset();
      } else if (response.status === 429) {
        setStatus(strings.contactStatusRate);
      } else {
        // Say plainly that nothing was stored, and name the Worker's code so the
        // failure can be reported and found in the logs.
        setStatus(json.error ? `${strings.contactStatusErr} (${json.error})` : strings.contactStatusErr);
      }
    } catch {
      setStatus(strings.contactStatusErr);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact data-capability="contact-message" data-operation="tool-spec" onSubmit={onSubmit} noValidate>
      <label className="field">
        <span className="field-label">{strings.contactNameLabel}</span>
        <input type="text" name="name" autoComplete="name" aria-required="true" />
      </label>
      <label className="field">
        <span className="field-label">{strings.contactEmailLabel}</span>
        <input type="email" name="email" autoComplete="email" aria-required="true" />
      </label>
      <label className="field">
        <span className="field-label">{strings.contactMessageLabel}</span>
        <textarea name="message" rows={6} placeholder={strings.contactMessagePlaceholder} aria-required="true" />
      </label>
      <div className="capability-actions">
        <button className="btn btn--primary primary" type="submit" disabled={sending}>
          {sending ? strings.contactSending : strings.contactSend}
        </button>
      </div>
      <p className="form-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
