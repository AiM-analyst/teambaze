import { apiFetch } from "./member-api";

const base = (clubId: string) =>
  `/api/clubs/${encodeURIComponent(clubId)}/finance-settings`;

export type FinanceProductCategory = "shop" | "match_fee" | "membership" | "other";

export interface FinanceProduct {
  id: string;
  name: string;
  description: string;
  amount: number;
  currency: string;
  category: FinanceProductCategory;
  active: boolean;
}

export interface FinanceAssignment {
  id: string;
  productId: string;
  memberId: string;
  invoiceId: string | null;
  createdAt: string;
}

export interface FinanceSettings {
  products: FinanceProduct[];
  assignments: FinanceAssignment[];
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
}

export const financeSettingsApi = {
  get: (clubId: string) =>
    apiFetch<{ ok: true; clubId: string; settings: FinanceSettings }>(base(clubId)),
  save: (clubId: string, settings: FinanceSettings) =>
    apiFetch<{ ok: true; clubId: string; settings: FinanceSettings }>(base(clubId), {
      method: "PATCH",
      body: JSON.stringify(settings),
    }),
};
