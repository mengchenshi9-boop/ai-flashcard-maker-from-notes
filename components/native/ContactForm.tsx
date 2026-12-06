"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "../../lib/ui-strings";

export function ContactForm({ strings }: { strings: UiStrings }) {
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  // The surface's states are visible the same way the tools' are: data-state
  // carries idle/working/success/error, and the status line inside the
  // data-tool-output region is the output the visitor reads.
  const [surfaceState, setSurfaceState] = useState<"idle" | "working" | "success" | "error">("idle");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const message = String(data.get("message") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    if (!message) {
      setStatus(strings.contactStatusEmpty);
      setSurfaceState("error");
      return;
    }
    setSending(true);
    setSurfaceState("working");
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
        setSurfaceState("success");
        form.reset();
      } else if (response.status === 429) {
        setStatus(strings.contactStatusRate);
        setSurfaceState("error");
      } else {
        // Say plainly that nothing was stored, and name the Worker's code so the
        // failure can be reported and found in the logs.
        setStatus(json.error ? `${strings.contactStatusErr} (${json.error})` : strings.contactStatusErr);
        setSurfaceState("error");
      }
    } catch {
      setStatus(strings.contactStatusErr);
      setSurfaceState("error");
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact data-capability="contact-message" data-operation="tool-spec" data-state={surfaceState} onSubmit={onSubmit} noValidate>
      <label className="field">
        <span className="field-label">{strings.contactNameLabel}</span>
        <input type="text" name="name" id="contact-name" data-tool-input="name" autoComplete="name" aria-required="true" />
      </label>
      <label className="field">
        <span className="field-label">{strings.contactEmailLabel}</span>
        <input type="email" name="email" id="contact-email" data-tool-input="email" autoComplete="email" aria-required="true" />
      </label>
      <label className="field">
        <span className="field-label">{strings.contactMessageLabel}</span>
        <textarea name="message" id="contact-message" data-tool-input="message" rows={6} placeholder={strings.contactMessagePlaceholder} aria-required="true" />
      </label>
      <p className="form-note" data-tool-note="retention">{strings.contactRetention}</p>
      <div className="capability-actions" data-tool-output>
        <button className="btn btn--primary primary" type="submit" disabled={sending}>
          {sending ? strings.contactSending : strings.contactSend}
        </button>
        <p className="form-status" data-shipsite-status role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </form>
  );
}
