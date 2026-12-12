"use client";

import Link from "next/link";
import { useMemberPlan } from "@/components/auth/useMemberPlan";

export function AdminSettingsLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { isAdmin, loading } = useMemberPlan();
  if (loading || !isAdmin) return null;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function useIsAdminSettingsVisible() {
  const { isAdmin, loading } = useMemberPlan();
  return { visible: isAdmin && !loading, loading };
}