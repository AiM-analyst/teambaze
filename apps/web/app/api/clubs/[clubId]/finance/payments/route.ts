/**
 * GET  /api/clubs/:clubId/finance/payments — recorded payments
 * POST /api/clubs/:clubId/finance/payments — record a manual payment
 *
 * Manual payments (bank transfer / cash) are the day-one path: they work
 * with no payment provider configured. When an invoice is supplied the
 * payment is allocated to it and the invoice total is recomputed in the same
 * transaction, so the two can never disagree.
 */
import {
  getDb,
  listClubPayments,
  recordManualPayment,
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
    const payments = await listClubPayments(getDb(), clubId);
    return Response.json({ ok: true, clubId, payments });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["finance.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const errors: Array<{ field: string; message: string }> = [];

    const amount = typeof raw.amount === "number" ? Math.round(raw.amount) : NaN;
    if (!Number.isFinite(amount) || amount <= 0) {
      errors.push({ field: "amount", message: "Enter an amount greater than zero (in pence)." });
    }
    const method = typeof raw.method === "string" ? raw.method : "";
    if (!method) errors.push({ field: "method", message: "Choose how the payment was received." });

    let invoiceId: string | null = null;
    if (raw.invoiceId !== undefined && raw.invoiceId !== null && raw.invoiceId !== "") {
      if (typeof raw.invoiceId !== "string" || !UUID_RE.test(raw.invoiceId.trim())) {
        errors.push({ field: "invoiceId", message: "invoiceId must be a UUID." });
      } else {
        invoiceId = raw.invoiceId.trim();
      }
    }
    const reason = typeof raw.reason === "string" ? raw.reason.trim() : "";
    if (reason.length > 160 || (!reason && !invoiceId)) errors.push({ field: "reason", message: "Enter a payment reason of up to 160 characters." });
    if (errors.length) return invalidFields(errors);

    const result = await recordManualPayment(getDb(), {
      clubId,
      actorUserId: user.id,
      input: {
        reason: reason || null,
        amount,
        method,
        invoiceId,
        providerReference:
          typeof raw.providerReference === "string" ? raw.providerReference.slice(0, 255) || null : null,
        receivedAt: typeof raw.receivedAt === "string" ? raw.receivedAt : null,
      },
    });
    if (!result.ok) {
      const messages: Record<string, string> = {
        invalid_amount: "Enter an amount greater than zero.",
        invalid_method: "That payment method is not supported for manual entry.",
        invoice_not_found: "No such invoice in this club.",
        overpayment: "That payment is more than the invoice's outstanding balance.",
      };
      return Response.json(
        { error: result.code, message: messages[result.code] ?? "That payment could not be recorded." },
        { status: 400 },
      );
    }
    return Response.json({ ok: true, clubId, paymentId: result.paymentId }, { status: 201 });
  });
}
