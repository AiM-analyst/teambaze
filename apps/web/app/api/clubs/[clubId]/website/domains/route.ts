import { and, eq } from "drizzle-orm";
import { clubs, getDb, getOrCreateClubWebsite, websiteDomains, writeAuditLog } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";
import { domainProof, matchesDomainProof, normaliseClubDomain } from "../../../../../../lib/website-domains";

export const dynamic = "force-dynamic";
type Context = { params: { clubId: string } };
const headers = { "Cache-Control": "private, no-store" };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

export async function GET(_req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId }) => {
    const db = getDb();
    const site = await getOrCreateClubWebsite(db, clubId);
    const [club] = await db.select({ slug: clubs.slug }).from(clubs).where(eq(clubs.id, clubId));
    const domains = await db.select().from(websiteDomains).where(eq(websiteDomains.websiteId, site.id));
    const origin = process.env.APP_URL;
    return json({ address: origin && club ? `${origin.replace(/\/$/, "")}/${club.slug}` : null,
      published: site.publicationStatus === "published",
      domains: domains.map(domain => ({ id: domain.id, domain: domain.domain,
        ownershipVerified: domain.verificationStatus === "verified", proof: domainProof(domain.id, domain.domain),
        connectionStatus: "awaiting_platform_setup" })) });
  });
}

export async function POST(req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const domain = normaliseClubDomain((body.value as { domain?: unknown } | null)?.domain);
    if (!domain) return json({ message: "Enter a domain such as www.yourclub.co.uk, without https:// or a page address." }, 400);
    const appHost = process.env.APP_URL ? new URL(process.env.APP_URL).hostname : null;
    if (domain === appHost) return json({ message: "Use your club’s own domain." }, 400);
    const db = getDb();
    const site = await getOrCreateClubWebsite(db, clubId);
    const existing = await db.select({ id: websiteDomains.id }).from(websiteDomains).where(eq(websiteDomains.websiteId, site.id));
    if (existing.length >= 5) return json({ message: "You can add up to five domains." }, 400);
    const result = await db.transaction(async tx => {
      const [row] = await tx.insert(websiteDomains).values({ websiteId: site.id, domain, verificationMethod: "dns_txt" }).onConflictDoNothing().returning();
      if (!row) return null;
      await writeAuditLog(tx, { clubId, actorUserId: user.id, action: "website.domain_added", resourceType: "website_domain", resourceId: row.id, metadata: { domain } });
      return row;
    });
    return result ? json({ ok: true }, 201) : json({ message: "This domain is already registered. Contact support if it belongs to you." }, 409);
  });
}

export async function PATCH(req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const id = (body.value as { id?: unknown } | null)?.id;
    if (typeof id !== "string" || !uuid.test(id)) return json({ message: "Choose a domain to verify." }, 400);
    const db = getDb();
    const site = await getOrCreateClubWebsite(db, clubId);
    const predicate = and(eq(websiteDomains.id, id), eq(websiteDomains.websiteId, site.id));
    const [domain] = await db.select().from(websiteDomains).where(predicate);
    if (!domain) return json({ message: "Domain not found." }, 404);
    const proof = domainProof(domain.id, domain.domain);
    let verified: boolean;
    try {
      const url = new URL("https://cloudflare-dns.com/dns-query");
      url.searchParams.set("name", proof.name); url.searchParams.set("type", "TXT");
      const response = await fetch(url, { headers: { Accept: "application/dns-json" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("DNS lookup failed");
      const dns = await response.json() as { Status?: number; Answer?: Array<{ type: number; data: string }> };
      if (dns.Status !== 0 && dns.Status !== 3) throw new Error("DNS lookup failed");
      verified = (dns.Answer ?? []).some(answer => answer.type === 16 && matchesDomainProof(answer.data, proof.value));
    } catch {
      return json({ message: "The DNS check is temporarily unavailable. Try again shortly." }, 502);
    }
    await db.transaction(async tx => {
      await tx.update(websiteDomains).set({ verificationStatus: verified ? "verified" : "pending", verifiedAt: verified ? new Date() : null }).where(predicate);
      await writeAuditLog(tx, { clubId, actorUserId: user.id, action: "website.domain_checked", resourceType: "website_domain", resourceId: id, metadata: { verified } });
    });
    return json({ verified, message: verified ? "Ownership verified. HTTPS and routing still need to be enabled before this domain is live." : "The TXT record was not found yet. Check the name and value at your DNS provider, then try again after the change has propagated." });
  });
}
