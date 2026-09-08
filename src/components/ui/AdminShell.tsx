"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AdminShell({ userName, children }: { userName: string; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("mailer-sidebar") === "collapsed");
      const saved = localStorage.getItem("mailer-theme");
      const isDark = saved === "dark" || (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
      setDark(isDark);
      document.documentElement.dataset.theme = isDark ? "dark" : "light";
    } catch { /* Storage can be unavailable in restricted browsers. */ }
  }, []);

  function toggleSidebar() {
    setCollapsed(!collapsed);
    try { localStorage.setItem("mailer-sidebar", collapsed ? "expanded" : "collapsed"); } catch {}
  }

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try { localStorage.setItem("mailer-theme", next ? "dark" : "light"); } catch {}
  }

  return (
    <div className="shell" data-shell="admin" data-collapsed={collapsed}>
      <a className="shell__skip" href="#main-content">Skip to content</a>
      <Sidebar />
      <Topbar userName={userName} collapsed={collapsed} onToggleSidebar={toggleSidebar} dark={dark} onToggleTheme={toggleTheme} />
      <main id="main-content" tabIndex={-1} className="shell__main">{children}</main>
    </div>
  );
}
