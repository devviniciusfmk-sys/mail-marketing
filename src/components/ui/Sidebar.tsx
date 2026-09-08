"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { NavIcon } from "./NavIcon";

export interface NavLink {
  href: string;
  label: string;
  /** Emoji/icon glyph shown before the label. */
  icon: ReactNode;
}

export interface NavGroup {
  /** Section heading; omit for the top (ungrouped) block. */
  title?: string;
  links: NavLink[];
}

/**
 * Hardcoded admin navigation. Routes are the top-level, navigable admin screens
 * from docs/CONTRACT-SUMMARY §6. Detail/editor routes (/contacts/[id],
 * /lists/[id], /templates/[id]/edit, /campaigns/[id]/{edit,send,report}) are
 * reached contextually from their parent list screen, not the sidebar.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    links: [{ href: "/dashboard", label: "Dashboard", icon: <NavIcon name="dashboard" /> }],
  },
  {
    title: "Audience",
    links: [
      { href: "/contacts", label: "Contacts", icon: <NavIcon name="contacts" /> },
      { href: "/contacts/import", label: "Import CSV", icon: <NavIcon name="import" /> },
      { href: "/lists", label: "Lists", icon: <NavIcon name="lists" /> },
    ],
  },
  {
    title: "Content",
    links: [
      { href: "/templates", label: "Templates", icon: <NavIcon name="templates" /> },
      { href: "/campaigns", label: "Campaigns", icon: <NavIcon name="mail" /> },
    ],
  },
  {
    title: "Settings",
    links: [
      { href: "/settings/smtp", label: "SMTP", icon: <NavIcon name="server" /> },
      { href: "/settings/users", label: "Users", icon: <NavIcon name="users" /> },
    ],
  },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href || pathname === "/";
  // Exact list routes should not stay active on their own sub-routes when a more
  // specific nav entry exists (e.g. /contacts vs /contacts/import).
  if (href === "/contacts") return pathname === "/contacts" || pathname.startsWith("/contacts/") && !pathname.startsWith("/contacts/import");
  return pathname === href || pathname.startsWith(href + "/");
}

/** Persistent admin sidebar: brand mark + grouped nav. Active link derived from
 *  the current pathname. Colors/spacing come from the --sidebar-* tokens. */
export function Sidebar() {
  const pathname = usePathname() || "";
  return (
    <aside id="primary-sidebar" className="shell__sidebar">
      <Link href="/dashboard" className="shell__brand" aria-label="Mailer dashboard">
        <span className="shell__brand-mark" aria-hidden>
          <NavIcon name="mail" />
        </span>
        <span className="shell__brand-name">Mailer<small>Marketing workspace</small></span>
      </Link>
      <Link href="/campaigns/new" className="shell__compose" aria-label="Create campaign" title="Create campaign">
        <NavIcon name="plus" /><span className="shell__nav-label">Create campaign</span>
      </Link>
      <nav className="shell__nav" aria-label="Primary">
        {NAV_GROUPS.map((group, gi) => (
          <div key={group.title ?? `grp-${gi}`}>
            {group.title && <div className="shell__nav-section">{group.title}</div>}
            {group.links.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-label={link.label}
                  title={link.label}
                  className="shell__nav-link"
                  aria-current={active ? "page" : undefined}
                >
                  <span className="shell__nav-icon" aria-hidden>
                    {link.icon}
                  </span>
                  <span className="shell__nav-label">{link.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="shell__sidebar-footer"><NavIcon name="mail" /><span>Your audience. Your message.</span></div>
    </aside>
  );
}
