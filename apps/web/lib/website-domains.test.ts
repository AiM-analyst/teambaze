import { describe, expect, it } from "vitest";
import { domainProof, matchesDomainProof, normaliseClubDomain } from "./website-domains";
describe("club domains", () => {
  it("normalises hostnames without accepting URLs or private destinations", () => {
    expect(normaliseClubDomain(" WWW.Harbour.co.uk. ")).toBe("www.harbour.co.uk");
    for (const value of ["https://club.co.uk", "club.co.uk/path", "club.co.uk:443", "*.club.co.uk", "127.0.0.1", "localhost", "club.local", "club.test", "bad..co.uk", "-bad.co.uk", "x.workers.dev", "x.pages.dev", "club.co.uk@evil.com"]) expect(normaliseClubDomain(value)).toBeNull();
  });
  it("requires exact TXT proof, including split DNS strings", () => {
    const proof = domainProof("1234", "www.harbour.co.uk");
    expect(proof.name).toBe("_teambaze.www.harbour.co.uk");
    expect(matchesDomainProof('"teambaze-verification=1234"', proof.value)).toBe(true);
    expect(matchesDomainProof('"teambaze-" "verification=1234"', proof.value)).toBe(true);
    expect(matchesDomainProof('"teambaze-verification=12345"', proof.value)).toBe(false);
    expect(matchesDomainProof(null, proof.value)).toBe(false);
  });
});
