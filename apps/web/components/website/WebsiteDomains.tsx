"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Modal, TextInput } from "@teambaze/ui";
import { Check, Copy, ExternalLink, Globe, Link2, ShieldCheck } from "lucide-react";
type Domain = { id: string; domain: string; ownershipVerified: boolean; proof: { type: string; name: string; value: string } };
type State = { address: string | null; published: boolean; domains: Domain[] };
export function WebsiteDomains({ clubId, onClose }: { clubId: string; onClose: () => void }) {
  const [state, setState] = useState<State | null>(null);
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const endpoint = `/api/clubs/${clubId}/website/domains`;
  const load = useCallback(async () => {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load your website addresses. Please try again.");
    setState(await response.json());
  }, [endpoint]);
  useEffect(() => { void load().catch(e => setError(e.message)); }, [load]);
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(value); }
    catch { setError("Copy was unavailable. Select the address or DNS value and copy it manually."); }
  }
  async function save(method: string, data: unknown) {
    if (busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not save your domain.");
      if (method === "POST") setDomain("");
      setNotice(result.message ?? "Domain saved. Add the TXT record below to verify ownership.");
      await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Please try again."); }
    finally { setBusy(false); }
  }
  return <Modal open onClose={onClose} title="Website Addresses">
    <div className="tb-domain-settings">
      <p>Your club website, on an address that feels like home.</p>
      {error && <Alert tone="warning" title="Website Addresses">{error}<Button variant="secondary" onClick={() => {setError(null); void load().catch(e => setError(e.message));}}>Retry</Button></Alert>}
      {notice && <p role="status">{notice}</p>}
      {!state && !error && <p role="status">Loading Website Addresses…</p>}
      {state && <>
        <section className="tb-domain-card">
          <div className="tb-domain-title"><Globe size={21} /><h3>Your TeamBaze Address</h3><Badge tone={state.published ? "mint" : "slate"}>{state.published ? "Published" : "Not Published"}</Badge></div>
          <p>Included with your club website. Keep using this address while you connect your domain.</p>
          {state.address ? <><code>{state.address}</code><div className="tb-domain-actions"><Button variant="secondary" onClick={() => void copy(state.address!)}>{copied === state.address ? <Check size={16}/> : <Copy size={16}/>} Copy Address</Button>{state.published && <a href={state.address} target="_blank" rel="noreferrer">Visit Website <ExternalLink size={15}/></a>}</div></> : <p>Your platform address is not configured yet.</p>}
        </section>
        <section className="tb-domain-card">
          <div className="tb-domain-title"><Link2 size={21}/><h3>Connect Your Own Domain</h3></div>
          <p>Already own a domain? Keep it with your current provider. Start by confirming that it belongs to your club.</p>
          <form onSubmit={e => {e.preventDefault(); void save("POST", { domain });}}>
            <TextInput id="club-custom-domain" label="Club Domain" placeholder="www.yourclub.co.uk" value={domain} onChange={e => setDomain(e.target.value)} required disabled={busy}/>
            <Button type="submit" loading={busy} disabled={!domain.trim() || busy}>Add Domain</Button>
          </form>
          <p className="tb-dash-caption">A custom domain must be purchased separately from a domain registrar. TeamBaze does not provide free domain registration.</p>
        </section>
        {state.domains.map(item => <section className="tb-domain-card" key={item.id}>
          <div className="tb-domain-title"><ShieldCheck size={21}/><h3>{item.domain}</h3><Badge tone={item.ownershipVerified ? "mint" : "slate"}>{item.ownershipVerified ? "Ownership Verified" : "Verify Ownership"}</Badge></div>
          <ol><li>Add this TXT record at the company that manages your domain’s DNS. Some providers require only <code>_teambaze</code> or <code>_teambaze.www</code> in the name field.</li></ol>
          <dl>{([['Type',item.proof.type],['Name',item.proof.name],['Value',item.proof.value]] as const).map(([label,value]) => <div className="tb-domain-record" key={label}><dt>{label}</dt><dd><code>{value}</code><button type="button" aria-label={`Copy ${label.toLowerCase()} for ${item.domain}`} onClick={() => void copy(value)}>{copied === value ? <Check size={16}/> : <Copy size={16}/>}</button></dd></div>)}</dl>
          <Button variant="secondary" loading={busy} disabled={busy} onClick={() => void save("PATCH", { id: item.id })}>Check Ownership</Button>
          <p className="tb-dash-caption">DNS updates may take time to become visible. Keep the verification record in place.</p>
          <div className="tb-domain-next"><strong>Next: Enable The Connection</strong><p>Custom-domain hosting and HTTPS are awaiting TeamBaze platform setup. This domain is not live yet. Keep your current website’s DNS pointing where it is until connection instructions are available.</p></div>
        </section>)}
      </>}
    </div>
  </Modal>;
}
