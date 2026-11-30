"use client";

import * as React from "react";
import { Alert, Button, Modal, TextInput } from "@teambaze/ui";
import { DemoForm } from "../../components/onboarding/DemoForm";

/* Demo-only "join by code" dialog. Nothing is verified — submit closes
 * nothing and posts nowhere; the full illustrative flow is /welcome/join. */
export function JoinModal({
  triggerLabel,
  triggerHint,
}: {
  triggerLabel: string;
  triggerHint: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        variant="ghost"
        fullWidth
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        {triggerLabel}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Join an Existing Club"
      >
        <p className="tb-auth__lede">
          Enter your 6-digit access code or slug. {triggerHint}
        </p>
        <Alert tone="info" title="Demo only — no code is checked">
          Submitting does nothing. Prefer the full page:{" "}
          <a href="/welcome/join">open /welcome/join →</a>
        </Alert>
        <DemoForm label="Join by code (demo)">
          <TextInput
            label="Organisation Code / Slug"
            id="joinmodal-code"
            name="code"
            placeholder="e.g. TB-892041 or riverside-fc"
            hint="Provided by your Club General Manager or athletic director"
          />
          <div className="tb-onb__invite-actions">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Verify &amp; Request Access
            </Button>
          </div>
        </DemoForm>
      </Modal>
    </>
  );
}
