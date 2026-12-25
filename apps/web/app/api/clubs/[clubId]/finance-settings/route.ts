import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { clubs, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

type ProductCategory = "shop" | "match_fee" | "membership" | "other";
type Product = {
  id: string;
  name: string;
  description: string;
  amount: number;
  currency: string;
  category: ProductCategory;
  active: boolean;
};
type Assignment = {
  id: string;
  productId: string;
  memberId: string;
  invoiceId: string | null;
  createdAt: string;
};
export type FinanceSettings = {
  products: Product[];
  assignments: Assignment[];
  vat: {
    enabled: boolean;
    rate: number;
    businessName: string;
    registrationNumber: string;
  };
  payout: {
    schedule: "manual" | "daily" | "weekly" | "monthly";
    accountName: string;
  };
};

const DEFAULT_SETTINGS: FinanceSettings = {
  products: [
    { id: "club-membership", name: "Club membership", description: "Annual club membership", amount: 6000, currency: "GBP", category: "membership", active: true },
    { id: "match-fee", name: "Match fee", description: "Per-match player contribution", amount: 1000, currency: "GBP", category: "match_fee", active: true },
    { id: "training-session", name: "Training session", description: "Training contribution", amount: 500, currency: "GBP", category: "match_fee", active: true },
    { id: "club-kit", name: "Club kit", description: "Playing kit and apparel", amount: 3500, currency: "GBP", category: "shop", active: true },
  ],
  assignments: [],
  vat: { enabled: false, rate: 20, businessName: "", registrationNumber: "" },
  payout: { schedule: "manual", accountName: "" },
};

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function mergeSettings(raw: unknown): FinanceSettings {
  const draft = objectValue(raw);
  const finance = objectValue(draft.finance);
  const products = Array.isArray(finance.products) ? finance.products : DEFAULT_SETTINGS.products;
  const assignments = Array.isArray(finance.assignments) ? finance.assignments : DEFAULT_SETTINGS.assignments;
  const vat = objectValue(finance.vat);
  const payout = objectValue(finance.payout);
  return {
    products: products as Product[],
    assignments: assignments as Assignment[],
    vat: {
      enabled: typeof vat.enabled === "boolean" ? vat.enabled : DEFAULT_SETTINGS.vat.enabled,
      rate: typeof vat.rate === "number" ? vat.rate : DEFAULT_SETTINGS.vat.rate,
      businessName: typeof vat.businessName === "string" ? vat.businessName : DEFAULT_SETTINGS.vat.businessName,
      registrationNumber: typeof vat.registrationNumber === "string" ? vat.registrationNumber : DEFAULT_SETTINGS.vat.registrationNumber,
    },
    payout: {
      schedule: ["manual", "daily", "weekly", "monthly"].includes(String(payout.schedule))
        ? payout.schedule as FinanceSettings["payout"]["schedule"]
        : DEFAULT_SETTINGS.payout.schedule,
      accountName: typeof payout.accountName === "string" ? payout.accountName : DEFAULT_SETTINGS.payout.accountName,
    },
  };
}

function cleanSettings(input: unknown, current: FinanceSettings): FinanceSettings {
  const value = objectValue(input);
  const categories: ProductCategory[] = ["shop", "match_fee", "membership", "other"];
  const products = Array.isArray(value.products)
    ? value.products.slice(0, 100).map((item) => {
      const product = objectValue(item);
      return {
        id: typeof product.id === "string" && product.id ? product.id.slice(0, 80) : randomUUID(),
        name: typeof product.name === "string" ? product.name.trim().slice(0, 120) : "Untitled product",
        description: typeof product.description === "string" ? product.description.trim().slice(0, 255) : "",
        amount: typeof product.amount === "number" && Number.isFinite(product.amount) ? Math.max(0, Math.round(product.amount)) : 0,
        currency: typeof product.currency === "string" ? product.currency.toUpperCase().slice(0, 3) || "GBP" : "GBP",
        category: categories.includes(product.category as ProductCategory) ? product.category as ProductCategory : "other",
        active: product.active !== false,
      };
    })
    : current.products;
  const assignments = Array.isArray(value.assignments)
    ? value.assignments.slice(0, 1000).flatMap((item) => {
      const assignment = objectValue(item);
      if (typeof assignment.productId !== "string" || typeof assignment.memberId !== "string") return [];
      return [{
        id: typeof assignment.id === "string" && assignment.id ? assignment.id.slice(0, 80) : randomUUID(),
        productId: assignment.productId.slice(0, 80),
        memberId: assignment.memberId.slice(0, 80),
        invoiceId: typeof assignment.invoiceId === "string" ? assignment.invoiceId.slice(0, 80) : null,
        createdAt: typeof assignment.createdAt === "string" ? assignment.createdAt : new Date().toISOString(),
      }];
    })
    : current.assignments;
  const vat = objectValue(value.vat);
  const payout = objectValue(value.payout);
  return {
    products,
    assignments,
    vat: {
      enabled: typeof vat.enabled === "boolean" ? vat.enabled : current.vat.enabled,
      rate: typeof vat.rate === "number" && Number.isFinite(vat.rate) ? Math.min(100, Math.max(0, vat.rate)) : current.vat.rate,
      businessName: typeof vat.businessName === "string" ? vat.businessName.trim().slice(0, 255) : current.vat.businessName,
      registrationNumber: typeof vat.registrationNumber === "string" ? vat.registrationNumber.trim().slice(0, 64) : current.vat.registrationNumber,
    },
    payout: {
      schedule: ["manual", "daily", "weekly", "monthly"].includes(String(payout.schedule))
        ? payout.schedule as FinanceSettings["payout"]["schedule"]
        : current.payout.schedule,
      accountName: typeof payout.accountName === "string" ? payout.accountName.trim().slice(0, 255) : current.payout.accountName,
    },
  };
}

export async function GET(_request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["finance.view"], async ({ clubId }) => {
    const [row] = await getDb().select({ onboardingDraft: clubs.onboardingDraft }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    if (!row) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json({ ok: true, clubId, settings: mergeSettings(row.onboardingDraft) });
  });
}

export async function PATCH(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["finance.manage"], async ({ clubId }) => {
    const input = await request.json().catch(() => null);
    const db = getDb();
    const [row] = await db.select({ onboardingDraft: clubs.onboardingDraft }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    if (!row) return Response.json({ error: "not_found" }, { status: 404 });
    const current = mergeSettings(row.onboardingDraft);
    const next = cleanSettings(input, current);
    const draft = objectValue(row.onboardingDraft);
    await db.update(clubs).set({ onboardingDraft: { ...draft, finance: next }, updatedAt: new Date() }).where(eq(clubs.id, clubId));
    return Response.json({ ok: true, clubId, settings: next });
  });
}
