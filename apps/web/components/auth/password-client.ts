/**
 * Client-safe password-policy check (no Node imports — never import
 * @teambaze/auth from a client component). Mirrors PASSWORD_POLICY so the
 * live meter matches server enforcement; the server re-validates always.
 */

export interface PolicyState {
  length: boolean;
  casing: boolean;
  number: boolean;
  symbol: boolean;
  valid: boolean;
  strength: "weak" | "fair" | "strong";
}

export function checkPasswordClient(password: string): PolicyState {
  const length = password.length >= 8;
  const casing = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const number = /[0-9]/.test(password);
  const symbol = /[^A-Za-z0-9]/.test(password);
  const valid = length && casing && number && symbol;
  const met = [length, casing, number, symbol].filter(Boolean).length;
  const strength =
    !length || met <= 1 ? "weak" : met === 4 && password.length >= 12 ? "strong" : "fair";
  return { length, casing, number, symbol, valid, strength };
}

export const POLICY_LABELS: Array<{ key: keyof Omit<PolicyState, "valid" | "strength">; label: string }> = [
  { key: "length", label: "At least 8 characters" },
  { key: "casing", label: "Uppercase and lowercase letters" },
  { key: "number", label: "At least one number" },
  { key: "symbol", label: "At least one symbol" },
];
