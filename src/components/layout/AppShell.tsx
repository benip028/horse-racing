"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import UserMenu from "@/components/auth/UserMenu";
import { NAV_ITEMS } from "./nav-config";

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const stroke = active ? "currentColor" : "currentColor";
  const className = `h-5 w-5 shrink-0 ${active ? "text-emerald-600" : "text-zinc-500"}`;

  if (name === "racing") {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    );
  }

  if (name === "football") {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={1.8}>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
      </svg>
    );
  }

  if (name === "account") {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    );
  }

  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
  );
}

function navIconName(href: string) {
  if (href.startsWith("/football")) return "football";
  if (href.startsWith("/account")) return "account";
  return "racing";
}

function isRacingModule(pathname: string) {
  return pathname === "/" || pathname.startsWith("/racing/");
}

function isActive(pathname: string, href: string) {
  if (href === "/") {
    return isRacingModule(pathname);
  }
  if (href === "/football") {
    return pathname === "/football" || pathname.startsWith("/football/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-emerald-600">
              HKJC Analytics
            </p>
            <p className="text-sm font-bold text-zinc-900">HKJC 分析工具</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/account"
              className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800"
            >
              帳戶
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-zinc-200 p-2 text-zinc-600"
              aria-label="開啟選單"
            >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="關閉選單"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-4">
              <p className="font-bold text-zinc-900">選單</p>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-2 text-zinc-500"
                aria-label="關閉"
              >
                ✕
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3">
              {NAV_ITEMS.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`mb-1 flex items-center gap-3 rounded-xl px-3 py-3 ${
                      active
                        ? "bg-emerald-50 text-emerald-900"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <NavIcon name={navIconName(item.href)} active={active} />
                    <div>
                      <p className="text-sm font-semibold">{item.label}</p>
                      <p className="text-xs text-zinc-500">{item.description}</p>
                    </div>
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-zinc-200 p-3">
              <UserMenu />
            </div>
          </aside>
        </div>
      )}

      <div className="lg:flex">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-zinc-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <div className="border-b border-zinc-200 px-5 py-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600">
              HKJC Analytics
            </p>
            <h1 className="mt-1 text-lg font-bold text-zinc-900">分析工具</h1>
            <p className="mt-1 text-xs text-zinc-500">賽馬 · 足球</p>
          </div>
          <nav className="flex-1 overflow-y-auto p-3">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`mb-1 flex items-center gap-3 rounded-xl px-3 py-3 transition ${
                    active
                      ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
                      : "text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <NavIcon name={navIconName(item.href)} active={active} />
                  <div>
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p className="text-xs text-zinc-500">{item.description}</p>
                  </div>
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-zinc-200 p-3">
            <UserMenu />
          </div>
        </aside>

        {/* Main content */}
        <main className="min-w-0 flex-1 pb-20 lg:pb-8">
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-center ${
                  active ? "text-emerald-700" : "text-zinc-500"
                }`}
              >
                <NavIcon name={navIconName(item.href)} active={active} />
                <span className="text-[11px] font-medium">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
        <div className="h-[env(safe-area-inset-bottom)]" />
      </nav>
    </div>
  );
}
