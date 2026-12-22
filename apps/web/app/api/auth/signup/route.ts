/**
 * POST /api/auth/signup — central account creation (server-only).
 * Creates ONE central user; never grants club roles. Verification OTP +
 * link issued; welcome email follows verification. No privileged roles
 * accepted from public input.
 */
import { and, eq, sql } from "drizzle-orm";
import {
  getDb,
  registrationApplications,
  registrationCodes,
  users,
  verificationTokens,
} from "@teambaze/database";
import {
  AUTH_TTL,
  SECURITY_EVENTS,
  generateOtp,
  generateToken,
  hashPassword,
  isValidEmail,
  maskEmail,
  normalizeEmail,
  sha256Hex,
  validatePassword,
} from "@teambaze/auth";
import { dispatchEmail, verifyLinkFor } from "../../../../lib/email";
import {
  CONSENT_VERSIONS,
  recordAudit,
  recordSecurityEvent,
  requestContext,
} from "../../../../lib/auth";
import { verifyEmailTemplate } from "@teambaze/notifications";

export const dynamic = "force-dynamic";

/**
 * Account types a person may choose at registration.
 *
 * `club_admin` and `coach` are intents, not grants: choosing them creates a
 * normal account and routes the person to club setup or to accept an
 * invitation. No role is ever attached by public signup — roles come from
 * club membership, which an existing admin approves.
 */
const PUBLIC_TYPES = ["player", "parent", "fan", "general", "club_admin", "coach"] as const;
type PublicType = (typeof PUBLIC_TYPES)[number];

interface SignupBody {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
  type?: string;
  code?: string;
  consent?: { terms?: boolean; privacy?: boolean; operational?: boolean };
  next?: string;
}

export async function POST(req: Request): Promise<Response> {
  let body: SignupBody;
  try {
    body = (await req.json()) as SignupBody;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";
  const confirm = body.confirm ?? "";
  const type: PublicType = PUBLIC_TYPES.includes(body.type as PublicType)
    ? (body.type as PublicType)
    : "general";
  if (body.type && !PUBLIC_TYPES.includes(body.type as PublicType)) {
    return Response.json(
      {
        error: "invalid_type",
        message: "Choose one of the listed account types.",
      },
      { status: 400 },
    );
  }
  const consent = body.consent ?? {};

  if (name.length < 2)
    return Response.json(
      { error: "invalid_name", message: "Please enter your full name." },
      { status: 400 },
    );
  if (!isValidEmail(email))
    return Response.json(
      { error: "invalid_email", message: "Enter a valid email address." },
      { status: 400 },
    );
  const pw = validatePassword(password);
  if (!pw.valid)
    return Response.json(
      {
        error: "weak_password",
        message: "Password does not meet all requirements.",
        failures: pw.failures,
      },
      { status: 400 },
    );
  if (password !== confirm)
    return Response.json(
      { error: "mismatch", message: "Passwords do not match." },
      { status: 400 },
    );
  if (!consent.terms || !consent.privacy || !consent.operational)
    return Response.json(
      {
        error: "consent_required",
        message: "Please accept the Terms, Privacy Policy and essential notifications.",
      },
      { status: 400 },
    );

  const db = getDb();
  const { ip, userAgent } = requestContext();

  const existing = await db
    .select({ id: users.id, accountStatus: users.accountStatus, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.normalizedEmail, email))
    .limit(1);
  if (existing.length > 0) {
    if (existing[0].deletedAt || existing[0].accountStatus === "deactivated") {
      return Response.json(
        {
          error: "account_deleted",
          message: "This email belongs to a previously deleted TeamBaze account. Use Continue with Google to restore it, or contact support if you no longer have access to that Google account.",
        },
        { status: 409 },
      );
    }
    // State 02 — duplicate, no new account, no details leaked.
    return Response.json(
      {
        error: "email_registered",
        message:
          "This email is already linked to an active TeamBaze account. Did you mean to sign in?",
      },
      { status: 409 },
    );
  }

  const [firstName, ...rest] = name.split(/\s+/);
  const codeHash = typeof body.code === "string" && body.code.trim() ? sha256Hex(body.code.trim()) : null;
  const passwordHash = hashPassword(password);
  const userId = await db.transaction(async (tx) => {
    const [code] = codeHash ? await tx.select().from(registrationCodes)
      .where(and(eq(registrationCodes.codeHash, codeHash), eq(registrationCodes.active, true)))
      .limit(1).for("update") : [];
    if (codeHash && (!code || (code.expiresAt && code.expiresAt <= new Date()) ||
        (code.usageLimit !== null && code.usageCount >= code.usageLimit))) return null;

    const [user] = await tx.insert(users).values({
      firstName: firstName.slice(0, 100),
      lastName: rest.join(" ").slice(0, 100) || null,
      displayName: name.slice(0, 200),
      email: body.email!.trim().slice(0, 255),
      normalizedEmail: email,
      passwordHash,
    }).returning({ id: users.id });
    if (code) {
      await tx.insert(registrationApplications).values({
        clubId: code.clubId, userId: user.id, registrationType: code.registrationType, registrationCodeId: code.id,
      });
      await tx.update(registrationCodes).set({ usageCount: sql`${registrationCodes.usageCount} + 1` })
        .where(eq(registrationCodes.id, code.id));
    }
    return user.id;
  });
  if (!userId) return Response.json({
    error: "invalid_code", message: "That registration code is invalid, expired or fully used.",
  }, { status: 400 });

  await recordSecurityEvent({
    userId,
    eventType: SECURITY_EVENTS.registrationInitiated,
    ipAddress: ip,
    userAgent,
    metadata: JSON.stringify({
      type,
      consentVersions: CONSENT_VERSIONS,
    }),
  });
  await recordSecurityEvent({
    userId,
    eventType: SECURITY_EVENTS.accountCreated,
    ipAddress: ip,
    userAgent,
  });
  await recordAudit({
    actorUserId: userId,
    action: "account.created",
    resourceType: "user",
    resourceId: userId,
    metadata: { type },
  });

  // Verification credentials: OTP + link, single-use, 15-min expiry.
  const otp = generateOtp();
  const linkToken = generateToken(32);
  const expiresAt = new Date(Date.now() + AUTH_TTL.verificationMs);
  await db.insert(verificationTokens).values([
    {
      userId,
      purpose: "email_verification_otp",
      tokenHash: sha256Hex(otp),
      expiresAt,
    },
    {
      userId,
      purpose: "email_verification_link",
      tokenHash: sha256Hex(linkToken),
      expiresAt,
    },
  ]);

  const displayName = name;
  const tpl = verifyEmailTemplate({
    name: displayName,
    code: otp,
    link: verifyLinkFor(linkToken),
    expiresMinutes: Math.round(AUTH_TTL.verificationMs / 60000),
  });
  const emailResult = await dispatchEmail({
    userId,
    to: email,
    message: tpl,
    eventKey: "email_verification",
  });

  return Response.json(
    {
      ok: true,
      email: maskEmail(email),
      expiresMinutes: Math.round(AUTH_TTL.verificationMs / 60000),
      retryAfter: Math.ceil(AUTH_TTL.resendCooldownMs / 1000),
      emailSent: emailResult.sent,
      emailError: emailResult.sent ? null : emailResult.error,
    },
    { status: 201 },
  );
}
