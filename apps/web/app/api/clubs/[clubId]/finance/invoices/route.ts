/**
 * GET  /api/clubs/:clubId/finance/invoices — invoices + billable members
 * POST /api/clubs/:clubId/finance/invoices — raise an invoice
 *
 * Gated on `finance.view` / `finance.manage`. Amounts arrive in MINOR units
 * (pence) and are stored as integers — the client never sends a float.
 */
import {
  createClubInvoice,
  getDb,
  listBillableMembers,
  listClubInvoices,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.view"], async ({ clubId }) => {
    const db = getDb();
    const [invoices, members] = await Promise.all([
      listClubInvoices(db, clubId),
      listBillableMembers(db, clubId),
    ]);
    return Response.json({ ok: true, clubId, invoices, members });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const errors: Array<{ field: string; message: string }> = [];

    const amountDue = typeof raw.amountDue === "number" ? Math.round(raw.amountDue) : NaN;
    if (!Number.isFinite(amountDue) || amountDue <= 0) {
      errors.push({ field: "amountDue", message: "Enter an amount greater than zero (in pence)." });
    }
    let billedUserId: string | null = null;
    if (raw.billedUserId !== undefined && raw.billedUserId !== null && raw.billedUserId !== "") {
      if (typeof raw.billedUserId !== "string" || !UUID_RE.test(raw.billedUserId.trim())) {
        errors.push({ field: "billedUserId", message: "billedUserId must be a UUID." });
      } else {
        billedUserId = raw.billedUserId.trim();
      }
    }
    const reason = typeof raw.reason === "string" ? raw.reason.trim() : "";
    if (reason.length > 160 || !reason) errors.push({ field: "reason", message: "Enter a payment reason of up to 160 characters." });
    if (errors.length) return invalidFields(errors);

    const result = await createClubInvoice(getDb(), {
      clubId,
      actorUserId: user.id,
      input: {
        reason: reason || null,
        billedUserId,
        amountDue,
        currency: typeof raw.currency === "string" ? raw.currency.slice(0, 3).toUpperCase() : "GBP",
        dueAt: typeof raw.dueAt === "string" ? raw.dueAt : null,
        issue: raw.issue !== false,
      },
    });
    if (!result.ok) {
      const messages: Record<string, string> = {
        not_a_club_member: "That person does not hold a membership in this club.",
        invalid_amount: "Enter an amount greater than zero.",
        invalid_due_date: "That due date is not valid.",
      };
      return Response.json(
        { error: result.code, message: messages[result.code] ?? "That invoice could not be created." },
        { status: 400 },
      );
    }
    return Response.json(
      { ok: true, clubId, invoiceId: result.invoiceId, invoiceNumber: result.invoiceNumber },
      { status: 201 },
    );
  });
}
