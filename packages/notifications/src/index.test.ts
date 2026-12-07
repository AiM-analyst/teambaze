import { describe, expect, it } from "vitest";
import {
  invitationAcceptedTemplate,
  passwordChangedTemplate,
  passwordResetTemplate,
  securityAlertTemplate,
  verifyEmailTemplate,
  welcomeEmailTemplate,
} from "./index.js";

describe("email templates", () => {
  it("verify template carries code + link, no secrets", () => {
    const m = verifyEmailTemplate({
      name: "Alex",
      code: "482913",
      link: "https://app/verify?token=abc",
      expiresMinutes: 15,
    });
    expect(m.html).toContain("482913");
    expect(m.html).toContain("https://app/verify?token=abc");
    expect(m.text).toContain("482913");
    expect(m.subject).toMatch(/verify/i);
    expect(m.html).not.toMatch(/api[_-]?key/i);
  });
  it("reset template states single-use + expiry", () => {
    const m = passwordResetTemplate({ link: "https://x", expiresMinutes: 60 });
    expect(m.text).toContain("single-use");
    expect(m.text).toContain("60 minutes");
  });
  it("all templates include brand + plaintext fallback + footer", () => {
    const all = [
      welcomeEmailTemplate("Sam"),
      passwordChangedTemplate("today"),
      securityAlertTemplate({ event: "New sign-in", when: "today", ip: "1.2.3.4" }),
      invitationAcceptedTemplate({ clubName: "Apex", role: "coach" }),
    ];
    for (const m of all) {
      expect(m.html).toContain("TeamBaze");
      expect(m.text.length).toBeGreaterThan(20);
      expect(m.html).toContain("automated message");
    }
  });
});

describe("provider failure handling", () => {
  const config = { apiKey: "re_test_key", from: "TeamBaze <no-reply@teambaze.test>" };
  const message = {
    to: "sam@example.com",
    subject: "Test",
    html: "<p>hi</p>",
    text: "hi",
  };

  function mockFetch(responses: Array<Response | Error>) {
    const calls: Array<unknown> = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (...args: unknown[]) => {
      calls.push(args);
      const next = responses.shift();
      if (!next) throw new Error("unexpected extra call");
      if (next instanceof Error) throw next;
      return next;
    }) as typeof fetch;
    return { calls, restore: () => (globalThis.fetch = original) };
  }

  it("succeeds on the first try", async () => {
    const { sendEmail } = await import("./index.js");
    const m = mockFetch([new Response(JSON.stringify({ id: "msg_1" }), { status: 200 })]);
    try {
      await expect(sendEmail(config, message)).resolves.toEqual({ id: "msg_1" });
      expect(m.calls).toHaveLength(1);
    } finally {
      m.restore();
    }
  });

  it("retries once on a 5xx and then succeeds", async () => {
    const { sendEmail } = await import("./index.js");
    const m = mockFetch([
      new Response("upstream boom", { status: 503 }),
      new Response(JSON.stringify({ id: "msg_2" }), { status: 200 }),
    ]);
    try {
      await expect(sendEmail(config, message)).resolves.toEqual({ id: "msg_2" });
      expect(m.calls).toHaveLength(2);
    } finally {
      m.restore();
    }
  });

  it("retries once on a network error", async () => {
    const { sendEmail } = await import("./index.js");
    const m = mockFetch([
      new Error("ECONNRESET"),
      new Response(JSON.stringify({ id: "msg_3" }), { status: 200 }),
    ]);
    try {
      await expect(sendEmail(config, message)).resolves.toEqual({ id: "msg_3" });
      expect(m.calls).toHaveLength(2);
    } finally {
      m.restore();
    }
  });

  it("never retries an auth failure and surfaces the provider message", async () => {
    const { sendEmail, ResendError } = await import("./index.js");
    const m = mockFetch([
      new Response(JSON.stringify({ message: "API key is invalid" }), { status: 401 }),
    ]);
    try {
      await expect(sendEmail(config, message)).rejects.toBeInstanceOf(ResendError);
      expect(m.calls).toHaveLength(1);
    } finally {
      m.restore();
    }
  });

  it("gives up after one retry and surfaces the last error", async () => {
    const { sendEmail } = await import("./index.js");
    const m = mockFetch([
      new Response("boom", { status: 500 }),
      new Response("boom", { status: 502 }),
    ]);
    try {
      await expect(sendEmail(config, message)).rejects.toThrow(/Resend delivery failed/);
      expect(m.calls).toHaveLength(2);
    } finally {
      m.restore();
    }
  });

  it("classifies retryability from the status", async () => {
    const { ResendError } = await import("./index.js");
    expect(new ResendError("x", 401).retryable).toBe(false);
    expect(new ResendError("x", 403).retryable).toBe(false);
    expect(new ResendError("x", 429).retryable).toBe(true);
    expect(new ResendError("x", 503).retryable).toBe(true);
    expect(new ResendError("x", null).retryable).toBe(true);
  });

  it("does not print recipients or bodies in production", async () => {
    const { devLogEmail } = await import("./index.js");
    const original = process.env.NODE_ENV;
    const logs: string[] = [];
    const spy = (line: unknown) => logs.push(String(line));
    const originalLog = console.log;
    console.log = spy;
    try {
      process.env.NODE_ENV = "production";
      devLogEmail(message);
      expect(logs).toHaveLength(0);
      process.env.NODE_ENV = "development";
      devLogEmail(message);
      expect(logs.join("\n")).toContain("sam@example.com");
      expect(logs.join("\n")).not.toContain("<p>hi</p>");
    } finally {
      console.log = originalLog;
      process.env.NODE_ENV = original;
    }
  });
});
