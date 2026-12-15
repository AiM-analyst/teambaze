"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Button, EmptyState, Modal } from "@teambaze/ui";
import { websiteApi, type WebsiteEnquiry } from "../../lib/club-ops-api";

export function WebsiteEnquiries({ clubId, onClose }: { clubId: string; onClose: () => void }) {
  const [enquiries, setEnquiries] = useState<WebsiteEnquiry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    websiteApi.listEnquiries(clubId).then((result) => {
      if (!active) return;
      if (result.ok) setEnquiries(result.data.enquiries);
      else setError("Could not load enquiries. Close this window and try again.");
    });
    return () => { active = false; };
  }, [clubId]);

  async function toggleHandled(enquiry: WebsiteEnquiry) {
    if (busy) return;
    setBusy(enquiry.id);
    setError(null);
    const result = await websiteApi.setEnquiryHandled(clubId, enquiry.id, !enquiry.handledAt);
    if (result.ok) {
      setEnquiries((rows) => rows?.map((row) => row.id === enquiry.id ? result.data.enquiry : row) ?? []);
    } else {
      setError("Could not update the enquiry. Try again.");
    }
    setBusy(null);
  }

  return (
    <Modal open onClose={onClose} title="Website enquiries">
      {error && <Alert tone="danger" title="Enquiries">{error}</Alert>}
      {!error && !enquiries && <p role="status">Loading enquiries…</p>}
      {enquiries?.length === 0 && (
        <EmptyState title="No enquiries yet" description="Messages from your website contact form will appear here." />
      )}
      {Boolean(enquiries?.length) && (
        <ul className="tb-builder__enquiries">
          {enquiries?.map((enquiry) => (
            <li key={enquiry.id}>
              <div className="tb-row">
                <strong>{enquiry.name}</strong>{" "}
                <Badge tone={enquiry.handledAt ? "mint" : "slate"}>
                  {enquiry.handledAt ? "Handled" : "New"}
                </Badge>
              </div>
              <p className="tb-dash-caption">{enquiry.email} · {new Date(enquiry.createdAt).toLocaleDateString()}</p>
              <p className="tb-builder__enquiry-message">{enquiry.message}</p>
              <Button
                variant="secondary"
                disabled={busy !== null}
                loading={busy === enquiry.id}
                onClick={() => void toggleHandled(enquiry)}
              >
                {enquiry.handledAt ? "Reopen" : "Mark handled"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
