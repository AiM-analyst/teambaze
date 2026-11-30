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
