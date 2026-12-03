"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type ModuleAccent = "emerald" | "sky";

const ACCENT: Record<
  ModuleAccent,
  { nav: string; active: string; inactive: string }
> = {
  emerald: {
    nav: "border-emerald-200 bg-emerald-50/80",
    active: "bg-emerald-600 text-white shadow-sm",
    inactive: "text-emerald-900 hover:bg-white/80",
  },
  sky: {
    nav: "border-sky-200 bg-sky-50/80",
    active: "bg-sky-600 text-white shadow-sm",
    inactive: "text-sky-900 hover:bg-white/80",
  },
};

export type ModuleTab = {
  href: string;
  label: string;
  exact?: boolean;
};

export default function ModuleSubNav({
  tabs,
  accent,
}: {
  tabs: readonly ModuleTab[];
  accent: ModuleAccent;
}) {
  const pathname = usePathname();
  const styles = ACCENT[accent];

  return (
    <nav
      className={`mb-6 flex flex-wrap gap-2 rounded-xl border p-2 ${styles.nav}`}
    >
      {tabs.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              active ? styles.active : styles.inactive
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}