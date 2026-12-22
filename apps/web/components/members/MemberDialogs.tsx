"use client";

import * as React from "react";
import { Alert, Badge, Button, Modal, Select, TextInput } from "@teambaze/ui";
import { memberApi, type Member, type RolesResponse } from "../../lib/member-api";
import {
  MEMBER_TYPES,
  PROTECTED_ROLES,
  STAFF_ROLE_KEYS,
  errorMessage,
  formatDateOrDash,
  memberName,
  roleLabel,
  statusLabel,
  statusTone,
  typeLabel,
} from "../../lib/member-ui";

/* ------------------------------------------------------------------ */
/* Add member                                                          */
/* ------------------------------------------------------------------ */

export function AddMemberDialog({
  open,
  clubId,
  onClose,
  onCreated,
  onOpenExisting,
}: {
  open: boolean;
  clubId: string;
  onClose: () => void;
  onCreated: (member: Member) => void;
  onOpenExisting?: (membershipId: string) => void;
}) {
  const [email, setEmail] = React.useState("");
  const [type, setType] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fields, setFields] = React.useState<Array<{ field: string; message: string }>>([]);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [duplicateMembershipId, setDuplicateMembershipId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setEmail("");
      setType("");
      setError(null);
      setFields([]);
      setSuccess(null);
      setDuplicateMembershipId(null);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields([]);
    const result = await memberApi.create(clubId, { email, membershipType: type as "" });
    setBusy(false);
    if (!result.ok) {
      setError(errorMessage(result.error, result.message ?? "The member could not be added."));
      setFields(result.fields ?? []);
      setDuplicateMembershipId(result.error === "duplicate_membership" && typeof result.details?.membershipId === "string" ? result.details.membershipId : null);
      return;
    }
    setSuccess(
      `${memberName(result.data.member)} was added as Pending. Approve their membership when you're ready.`,
    );
    onCreated(result.data.member);
    window.setTimeout(onClose, 900);
  }

  return (
    <Modal open={open} onClose={onClose} title="Add Member">
      {error && <Alert tone="danger" title="Could not add member">{error}</Alert>}
      {duplicateMembershipId && onOpenExisting && (
        <Alert tone="info" title="Already added">
          This email already belongs to a club member. Open their role controls to add another role without creating a duplicate membership.
          <div className="tb-member-form__actions">
            <Button type="button" onClick={() => onOpenExisting(duplicateMembershipId)}>Open member roles</Button>
          </div>
        </Alert>
      )}
      {success && <Alert tone="success" title="Member added">{success}</Alert>}
      <form className="tb-member-form" onSubmit={submit}>
        <p className="tb-auth__help">
          Enter the email of an existing TeamBaze account. New memberships always start
          Pending; no account or invitation is created here.
        </p>
        <TextInput
          label="Email address"
          id="add-member-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="coach@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {fields.filter((f) => f.field === "email").map((f) => (
          <p className="tb-field-error" key={`email-${f.message}`}>{f.message}</p>
        ))}
        <Select
          label="Membership type"
          id="add-member-type"
          name="membershipType"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={[
            { value: "", label: "General (default)" },
            ...MEMBER_TYPES.map((t) => ({ value: t, label: typeLabel(t) })),
          ]}
        />
        {fields.filter((f) => f.field === "membershipType").map((f) => (
          <p className="tb-field-error" key={`type-${f.message}`}>{f.message}</p>
        ))}
        <div className="tb-member-form__actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add Member"}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Confirmation for sensitive actions                                  */
/* ------------------------------------------------------------------ */

export function ConfirmActionDialog({
  open,
  title,
  message,
  confirmLabel,
  destructive = false,
  reasonRequired = false,
  busy = false,
  error = null,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  reasonRequired?: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason?: string) => void;
}) {
  const [reason, setReason] = React.useState("");
  React.useEffect(() => {
    if (open) setReason("");
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p>{message}</p>
      {error && <Alert tone="danger" title="Action failed">{error}</Alert>}
      {reasonRequired && (
        <TextInput
          label="Reason (optional, saved to the audit log)"
          id="suspend-reason"
          name="reason"
          placeholder="e.g. missed payments"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      )}
      <div className="tb-member-form__actions">
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button
          type="button"
          variant={destructive ? "destructive" : "primary"}
          disabled={busy}
          onClick={() => onConfirm(reason || undefined)}
        >
          {busy ? "Working…" : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Details                                                             */
/* ------------------------------------------------------------------ */

export function MemberDetailsDialog({
  open,
  clubId,
  membershipId,
  permissions,
  onClose,
  onAction,
  onChangeRoles,
}: {
  open: boolean;
  clubId: string;
  membershipId: string | null;
  permissions: readonly string[];
  onClose: () => void;
  onAction: (member: Member, action: "approve" | "suspend" | "reinstate" | "remove") => void;
  onChangeRoles: (member: Member) => void;
}) {
  const [member, setMember] = React.useState<Member | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !membershipId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMember(null);
    memberApi
      .detail(clubId, membershipId)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.ok) setMember(result.data.member);
        else setError(errorMessage(result.error, result.message ?? "Could not load this member."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, clubId, membershipId]);

  const can = (key: string) => permissions.includes(key);
  const actions: Array<{ key: "approve" | "suspend" | "reinstate"; label: string; allowed: boolean }> = [
    { key: "approve", label: "Approve", allowed: member?.status === "pending" && can("members.approve") },
    { key: "suspend", label: "Suspend", allowed: member?.status === "active" && can("members.suspend") },
    { key: "reinstate", label: "Reinstate", allowed: member?.status === "suspended" && can("members.suspend") },
  ];

  return (
    <Modal open={open} onClose={onClose} title="Member Details">
      {loading && <p>Loading member…</p>}
      {error && <Alert tone="danger" title="Details unavailable">{error}</Alert>}
      {member && !loading && (
        <div className="tb-member-details">
          <div className="tb-member-details__head">
            <div>
              <h3>{memberName(member)}</h3>
              <p className="tb-auth__help">{member.membershipNumber}</p>
            </div>
            <Badge tone={statusTone(member.status)}>{statusLabel(member.status)}</Badge>
          </div>
          <dl className="tb-kv">
            <dt>Email</dt><dd>{member.user?.email ?? "Not visible"}</dd>
            <dt>Membership type</dt><dd>{typeLabel(member.type)}</dd>
            <dt>Joined</dt><dd>{formatDateOrDash(member.joinedAt)}</dd>
            <dt>Added</dt><dd>{formatDateOrDash(member.createdAt)}</dd>
            <dt>Roles</dt><dd>{member.roles.length ? member.roles.map(roleLabel).join(", ") : "No roles"}</dd>
          </dl>
          <div className="tb-member-details__actions">
            {actions.filter((a) => a.allowed).map((a) => (
              <Button key={a.key} onClick={() => onAction(member, a.key)}>{a.label}</Button>
            ))}
            {can("members.suspend") && member.status !== "inactive" && (
              <Button variant="destructive" onClick={() => onAction(member, "remove")}>Remove from club</Button>
            )}
            {can("roles.manage") && (
              <Button variant="secondary" onClick={() => onChangeRoles(member)}>Manage Roles</Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

export function RolesDialog({
  open,
  clubId,
  member,
  onClose,
  onSaved,
}: {
  open: boolean;
  clubId: string;
  member: Member | null;
  onClose: () => void;
  onSaved: (member: Member) => void;
}) {
  const [roles, setRoles] = React.useState<Array<{ key: string; name: string; scope: string }>>([]);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !member) return;
    const controller = new AbortController();
    setError(null);
    setSelected(new Set(member.roles));
    memberApi.roleCatalog(clubId, member.membershipId).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) setRoles((result.data as RolesResponse).roles);
      else setError(errorMessage(result.error, result.message ?? "Could not load roles."));
    });
    return () => controller.abort();
  }, [open, clubId, member]);

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function submit() {
    if (!member || busy) return;
    setBusy(true);
    setError(null);
    const grant = [...selected].filter((k) => !member.roles.includes(k));
    const revoke = member.roles.filter((k) => !selected.has(k));
    const result = await memberApi.setRoles(clubId, member.membershipId, { grant, revoke });
    setBusy(false);
    if (!result.ok) {
      setError(errorMessage(result.error, result.message ?? "Roles could not be updated."));
      return;
    }
    onSaved(result.data.member);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={`Roles — ${member ? memberName(member) : ""}`}>
      <p className="tb-auth__help">
        A member can hold several roles at once — a coach can also play, a player can also be a
        parent. Platform roles and Club Owner are not assignable here.
      </p>
      {member?.junior && (
        <Alert tone="warning" title="Junior member">
          This member is under 18, so staff roles (coach, manager, admin, finance, webmaster) cannot
          be assigned. Participant roles remain available.
        </Alert>
      )}
      {error && <Alert tone="danger" title="Roles unavailable">{error}</Alert>}
      <div className="tb-role-list">
        {roles.map((role) => {
          const protectedRole = PROTECTED_ROLES.includes(role.key);
          const juniorBlocked = Boolean(member?.junior) && STAFF_ROLE_KEYS.includes(role.key);
          return (
            <label className="tb-role-option" key={role.key}>
              <input
                type="checkbox"
                checked={selected.has(role.key)}
                disabled={protectedRole || role.scope !== "club" || juniorBlocked}
                onChange={() => toggle(role.key)}
              />
              <span>{roleLabel(role.key)}</span>
              {protectedRole && <span className="tb-auth__help">Protected</span>}
              {juniorBlocked && <span className="tb-auth__help">Adults only</span>}
            </label>
          );
        })}
        {roles.length === 0 && !error && <p className="tb-auth__help">No club roles available.</p>}
      </div>
      <div className="tb-member-form__actions">
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="button" onClick={submit} disabled={busy}>{busy ? "Saving…" : "Save Roles"}</Button>
      </div>
    </Modal>
  );
}
