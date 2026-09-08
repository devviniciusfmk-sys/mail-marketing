"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { NavIcon } from "./NavIcon";
import { NAV_GROUPS } from "./Sidebar";

export interface TopbarProps {
  userName: string;
  avatarInitial?: string;
  logoutHref?: string;
  left?: ReactNode;
  collapsed?: boolean;
  onToggleSidebar?: () => void;
  dark?: boolean;
  onToggleTheme?: () => void;
}

export function Topbar({ userName, avatarInitial, logoutHref = "/api/auth/logout", left, collapsed, onToggleSidebar, dark, onToggleTheme }: TopbarProps) {
  const pathname = usePathname();
  const section = NAV_GROUPS.flatMap(group => group.links)
    .filter(link => pathname === link.href || pathname.startsWith(link.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const initial = (avatarInitial || userName.trim().charAt(0) || "?").toUpperCase();
  return (
    <header className="shell__topnav">
      <div className="shell__context">
        <button type="button" className="ui-icon-btn shell__sidebar-toggle" onClick={onToggleSidebar} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} aria-controls="primary-sidebar" title="Toggle sidebar"><NavIcon name="panel" /></button>
        <span className="shell__divider" />
        <div className="shell__topnav-title">{left ?? section?.label ?? "Workspace"}</div>
      </div>
      <div className="shell__topnav-actions">
        <button type="button" className="ui-icon-btn" onClick={onToggleTheme} aria-label={dark ? "Use light theme" : "Use dark theme"} title={dark ? "Use light theme" : "Use dark theme"}><NavIcon name={dark ? "sun" : "moon"} /></button>
        <span className="shell__user" title={userName}>
          <span className="shell__avatar" aria-hidden>{initial}</span>
          <span className="shell__user-name">{userName}</span>
        </span>
        <a className="shell__logout" href={logoutHref}>Log out</a>
      </div>
    </header>
  );
}
