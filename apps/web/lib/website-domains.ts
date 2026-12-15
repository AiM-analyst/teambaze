/** Hostnames only: never accept URLs, ports, paths or private addresses. */
export function normaliseClubDomain(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase().replace(/\.$/, "");
  if (value.length > 253 || !value.includes(".") || /[^a-z0-9.-]/.test(value)) return null;
  const labels = value.split(".");
  if (labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  if (!/^[a-z]{2,63}$/.test(labels.at(-1)!)) return null;
  if (["localhost", "local", "internal", "test", "invalid", "example"].includes(labels.at(-1)!)) return null;
  if (value === "workers.dev" || value.endsWith(".workers.dev") || value === "pages.dev" || value.endsWith(".pages.dev")) return null;
  return value;
}
export function domainProof(id: string, domain: string) {
  return { type: "TXT" as const, name: `_teambaze.${domain}`, value: `teambaze-verification=${id}` };
}
/** DNS-over-HTTPS TXT answers can be split into quoted character strings. */
export function matchesDomainProof(data: unknown, expected: string): boolean {
  if (typeof data !== "string") return false;
  return data === expected || (data.match(/"([^"\\]*)"/g) ?? []).map(part => part.slice(1, -1)).join("") === expected;
}
