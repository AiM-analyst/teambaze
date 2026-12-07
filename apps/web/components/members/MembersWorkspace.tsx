"use client";

import * as React from "react";
import { Alert, Badge, Button, EmptyState, SearchInput, Select, Table } from "@teambaze/ui";
import { memberApi, type Member } from "../../lib/member-api";
import {
  availableActions,
  canCreate,
  canManageRoles,
  errorMessage,
  formatDateOrDash,
  memberName,
  paginationLabel,
  roleLabel,
  statusLabel,
  statusTone,
  typeLabel,
} from "../../lib/member-ui";
import {
  AddMemberDialog,
  ConfirmActionDialog,
  MemberDetailsDialog,
  RolesDialog,
} from "./MemberDialogs";
import { ImportMembersDialog } from "./ImportMembersDialog";
import "./members.css";
import { Eye, FileDown, Sparkles, UserPlus } from "lucide-react";

type Action = "approve" | "suspend" | "reinstate";

export function MembersWorkspace({
  clubId,
  permissions,
}: {
  clubId: string;
  permissions: string[];
}) {
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [type, setType] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<Member[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [addOpen, setAddOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [detailsId, setDetailsId] = React.useState<string | null>(null);
  const [rolesMember, setRolesMember] = React.useState<Member | null>(null);
  const [pendingAction, setPendingAction] = React.useState<{ member: Member; action: Action } | null>(null);
  const [actionBusy, setActionBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setPage(1);
  }, [debounced, status, type]);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    memberApi
      .list(clubId, { search: debounced, status, type, offset: (page - 1) * 20, limit: 20 })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.ok) {
          setError(errorMessage(result.error, result.message ?? "Members could not be loaded."));
          setData([]);
          setTotal(0);
          return;
        }
        setData(result.data.members);
        setTotal(result.data.page.total);
      setTotalPages(Math.max(1, Math.ceil(result.data.page.total / result.data.page.limit)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, debounced, status, type, page, reloadToken]);

  async function runAction(reason?: string) {
    if (!pendingAction || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    const { member, action } = pendingAction;
    let result;
    switch (action) {
      case "approve":
        result = await memberApi.approve(clubId, member.membershipId);
        break;
      case "suspend":
        result = await memberApi.suspend(clubId, member.membershipId, reason);
        break;
      case "reinstate":
        result = await memberApi.reinstate(clubId, member.membershipId);
        break;
    }
    setActionBusy(false);
    if (!result.ok) {
      setActionError(errorMessage(result.error, result.message ?? "The action could not be completed."));
      return;
    }
    setPendingAction(null);
    setDetailsId(null);
    refresh();
  }

  const actionCopy: Record<Action, { title: string; message: string; confirm: string; destructive: boolean }> = {
    approve: {
      title: "Approve membership",
      message: "This will make the membership Active and grant the member access to club resources.",
      confirm: "Approve member",
      destructive: false,
    },
    suspend: {
      title: "Suspend membership",
      message: "This suspends the member's access to protected club resources until they are reinstated.",
      confirm: "Suspend member",
      destructive: true,
    },
    reinstate: {
      title: "Reinstate membership",
      message: "This restores Active status. Roles that were revoked stay revoked.",
      confirm: "Reinstate member",
      destructive: false,
    },
  };

  const typeTabs = [
    { value: "", label: "All" },
    { value: "player", label: "Players" },
    { value: "staff", label: "Coaches" },
    { value: "parent", label: "Guardians" },
  ];

  return (
    <div className="tb-page">
      {/* ---- Header: title, role tabs, actions ---- */}
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Members</h1>
            <Badge tone="mint">Directory Live</Badge>
          </div>
          <p>
            Manage your club&apos;s players, coaching staff, medical personnel, and guardians.
          </p>
        </div>
        <div className="tb-dash-toolbar">
          <div className="tb-dash-tabs" role="tablist" aria-label="Member type">
            {typeTabs.map((tab) => (
              <button
                key={tab.value || "all"}
                type="button"
                role="tab"
                aria-selected={type === tab.value}
                className={
                  type === tab.value ? "tb-dash-tab tb-dash-tab--active" : "tb-dash-tab"
                }
                onClick={() => setType(tab.value)}
              >
                <span>{tab.label}</span>
                {type === tab.value && (
                  <span className="tb-dash-tab__count">{loading ? "…" : total}</span>
                )}
              </button>
            ))}
          </div>
          {canCreate(permissions) && (
            <div className="tb-member-head__actions">
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                <FileDown size={18} aria-hidden="true" />
                Import CSV
              </Button>
              <Button onClick={() => setAddOpen(true)}>
                <UserPlus size={20} aria-hidden="true" />
                Add Member
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* ---- Copilot band ---- */}
      <section className="tb-dash-copilot" aria-label="TeamBaze Copilot">
        <div className="tb-dash-copilot__glow" aria-hidden="true" />
        <div className="tb-dash-copilot__inner">
          <div className="tb-dash-copilot__head">
            <div>
              <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                <Sparkles size={20} aria-hidden="true" style={{ color: "var(--d-secondary-fixed)" }} />
                <span
                  className="tb-dash-copilot__status"
                  style={{ textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}
                >
                  TeamBaze Copilot
                </span>
                <span className="tb-dash-copilot__sub">• Neural squad intelligence</span>
              </div>
              <p className="tb-dash-copilot__sub" style={{ marginTop: "var(--d-space-xs)" }}>
                Ask about rosters, availability, or outstanding paperwork across this club.
              </p>
            </div>
            <a className="tb-link" href="/ask-ai" style={{ color: "var(--d-secondary-fixed)" }}>
              Open copilot
            </a>
          </div>
          <div className="tb-dash-copilot__chips">
            <span
              className="tb-dash-copilot__status"
              style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
            >
              Quick queries:
            </span>
            <a className="tb-dash-copilot__chip" href="/ask-ai?q=Unassigned+players">
              &ldquo;Unassigned players&rdquo;
            </a>
            <a className="tb-dash-copilot__chip" href="/ask-ai?q=Missing+emergency+contacts">
              &ldquo;Missing emergency contacts&rdquo;
            </a>
            <a className="tb-dash-copilot__chip" href="/ask-ai?q=Squad+availability+for+Saturday">
              &ldquo;Squad availability for Saturday&rdquo;
            </a>
          </div>
        </div>
      </section>

      {/* ---- Filter bar ---- */}
      <div className="tb-member-toolbar">
        <SearchInput
          label="Search members"
          placeholder="Search by name, email, membership number, or role..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Status"
          id="member-status-filter"
          name="status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: "", label: "All statuses" },
            { value: "pending", label: "Pending" },
            { value: "active", label: "Active" },
            { value: "suspended", label: "Suspended" },
            { value: "rejected", label: "Rejected" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
        <Select
          label="Type"
          id="member-type-filter"
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={[
            { value: "", label: "All types" },
            { value: "general", label: "General" },
            { value: "player", label: "Player" },
            { value: "parent", label: "Parent" },
            { value: "staff", label: "Staff" },
            { value: "fan", label: "Fan" },
          ]}
        />
      </div>

      {error && (
        <Alert tone="danger" title="Members unavailable">
          {error}
          <Button variant="secondary" onClick={refresh}>Try again</Button>
        </Alert>
      )}

      {!error && loading && (
        <div className="tb-member-loading" role="status" aria-busy="true">
          Loading members…
        </div>
      )}

      {!error && !loading && data.length === 0 && (
        <EmptyState
          title="No members found"
          description="Try a different search or filter, or add a member to this club."
        />
      )}

      {!error && !loading && data.length > 0 && (
        <>
          <Table<Member>
            caption="Club members"
            getRowId={(member) => member.membershipId}
            columns={[
              {
                key: "member",
                header: "Athlete / Staff",
                render: (member) => {
                  const name = memberName(member);
                  const parts = name.trim().split(/\s+/).filter(Boolean);
                  const ini =
                    (parts[0]?.[0] ?? "?").toUpperCase() +
                    (parts.length > 1 ? (parts[parts.length - 1][0] ?? "").toUpperCase() : "");
                  return (
                    <button
                      className="tb-member-name"
                      onClick={() => setDetailsId(member.membershipId)}
                    >
                      <span className="tb-member-avatar" aria-hidden="true">
                        {ini}
                      </span>
                      <span className="tb-member-id">
                        <span className="tb-member-id__name">{name}</span>
                        <span className="tb-member-id__meta">
                          {member.user?.email ?? member.user?.emailMasked ?? "No email on file"}
                          {" • ID: "}
                          {member.membershipNumber}
                        </span>
                      </span>
                    </button>
                  );
                },
              },
              {
                key: "roles",
                header: "Role & Badge",
                render: (member) =>
                  member.roles.length === 0 ? (
                    <span className="tb-member-muted">—</span>
                  ) : (
                    <span className="tb-member-role">
                      {member.roles.slice(0, 2).map(roleLabel).join(", ")}
                      {member.roles.length > 2 ? ` +${member.roles.length - 2}` : ""}
                    </span>
                  ),
              },
              {
                key: "type",
                header: "Type",
                render: (member) => (
                  <span className="tb-member-type">{typeLabel(member.type)}</span>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (member) => (
                  <Badge tone={statusTone(member.status)}>{statusLabel(member.status)}</Badge>
                ),
              },
              {
                key: "joined",
                header: "Joined",
                render: (member) => (
                  <span className="tb-member-muted">
                    {formatDateOrDash(member.joinedAt ?? member.createdAt)}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (member) => {
                  const actions = availableActions(member.status, permissions);
                  return (
                    <span className="tb-member-actions">
                      <button
                        type="button"
                        className="tb-member-iconbtn"
                        onClick={() => setDetailsId(member.membershipId)}
                        aria-label={`View ${memberName(member)}`}
                        title="View details"
                      >
                        <Eye size={20} />
                      </button>
                      {actions.map((action) => (
                        <Button
                          key={`${member.membershipId}-${action}`}
                          variant="secondary"
                          onClick={() => {
                            setPendingAction({ member, action });
                            setActionError(null);
                          }}
                        >
                          {action.charAt(0).toUpperCase() + action.slice(1)}
                        </Button>
                      ))}
                      {canManageRoles(permissions) && (
                        <Button variant="secondary" onClick={() => setRolesMember(member)}>
                          Roles
                        </Button>
                      )}
                    </span>
                  );
                },
              },
            ]}
            rows={data}
          />
          <div className="tb-member-pagination">
            <span>{paginationLabel(page, totalPages, total)}</span>
            <div>
              <Button
                variant="secondary"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <AddMemberDialog
        open={addOpen}
        clubId={clubId}
        onClose={() => setAddOpen(false)}
        onCreated={refresh}
      />
      {importOpen && (
        <ImportMembersDialog
          clubId={clubId}
          onClose={() => setImportOpen(false)}
          onImported={refresh}
        />
      )}
      <MemberDetailsDialog
        open={Boolean(detailsId)}
        clubId={clubId}
        membershipId={detailsId}
        permissions={permissions}
        onClose={() => setDetailsId(null)}
        onAction={(member, action) => {
          setDetailsId(null);
          setPendingAction({ member, action });
          setActionError(null);
        }}
        onChangeRoles={(member) => {
          setDetailsId(null);
          setRolesMember(member);
        }}
      />
      <RolesDialog
        open={Boolean(rolesMember)}
        clubId={clubId}
        member={rolesMember}
        onClose={() => setRolesMember(null)}
        onSaved={refresh}
      />
      <ConfirmActionDialog
        open={Boolean(pendingAction)}
        title={pendingAction ? actionCopy[pendingAction.action].title : ""}
        message={pendingAction ? actionCopy[pendingAction.action].message : ""}
        confirmLabel={pendingAction ? actionCopy[pendingAction.action].confirm : "Confirm"}
        destructive={pendingAction ? actionCopy[pendingAction.action].destructive : false}
        reasonRequired={pendingAction?.action === "suspend"}
        busy={actionBusy}
        error={actionError}
        onClose={() => setPendingAction(null)}
        onConfirm={runAction}
      />
    </div>
  );
}
