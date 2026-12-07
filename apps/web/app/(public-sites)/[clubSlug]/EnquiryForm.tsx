"use client";

import * as React from "react";

/**
 * Public contact form. Posts to /api/public/:clubSlug/enquiry and shows an
 * honest result — a message is only reported as sent once the server has
 * stored it.
 */
export function EnquiryForm({ clubSlug, heading }: { clubSlug: string; heading?: string }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [state, setState] = React.useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError(null);
    try {
      const res = await fetch(`/api/public/${encodeURIComponent(clubSlug)}/enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? "Your message could not be sent. Please try again.");
        setState("error");
        return;
      }
      setState("sent");
      setName("");
      setEmail("");
      setMessage("");
    } catch {
      setError("Could not reach the club. Check your connection and try again.");
      setState("error");
    }
  }

  if (state === "sent") {
    return (
      <div className="tb-public__form">
        <p className="tb-public__form-sent" role="status">
          Thanks — your message has been sent to the club.
        </p>
      </div>
    );
  }

  return (
    <form className="tb-public__form" onSubmit={onSubmit}>
      {heading && <h3>{heading}</h3>}
      {error && (
        <p className="tb-public__form-error" role="alert">
          {error}
        </p>
      )}
      <label>
        Your name
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          autoComplete="name"
        />
      </label>
      <label>
        Email address
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </label>
      <label>
        Message
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          minLength={10}
          rows={5}
        />
      </label>
      <button type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}