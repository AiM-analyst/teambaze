"use client";

import { SearchInput, DropdownMenu } from "@teambaze/ui";

export interface TopbarProps {
title: string;
onMenuClick?: () => void;
showMenuButton?: boolean;
}

export function Topbar({ title, onMenuClick, showMenuButton = false }: TopbarProps) {
return (
<header className="tb-topbar">
{showMenuButton && (
<button
type="button"
className="tb-topbar__menu"
onClick={onMenuClick}
aria-label="Open navigation"
>
☰
</button>
)}
<div className="tb-topbar__crumbs">
<span className="tb-topbar__crumb">Dashboard</span>
<span className="tb-topbar__sep" aria-hidden="true">
/
</span>
<h1 className="tb-topbar__title">{title}</h1>
</div>
<div className="tb-topbar__search">
<SearchInput label="Search fixtures, athletes" placeholder="Search fixtures, athletes..." />
</div>
<div className="tb-topbar__actions">
<span className="tb-topbar__date">This Week: Nov 17 – Nov 23, 2025</span>
<a className="tb-topbar__ai" href="/ask-ai">
✦ Ask AI
</a>
<a className="tb-topbar__bell tb-topbar__bell--link" href="/reports" aria-label="Notifications, 9 unread (demo — opens reports)">
<span aria-hidden="true">🔔</span>
<span className="tb-topbar__dot" aria-hidden="true" />
</a>
<DropdownMenu
triggerLabel="Alex Morgan"
items={[
{ id: "profile", label: "Profile settings", href: "/settings" },
{ id: "club", label: "Club settings", href: "/settings" },
{ id: "signout", label: "Sign out", href: "/" },
]}
/>
</div>
</header>
);
}
