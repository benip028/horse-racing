"use client";

import Link from "next/link";
import { useMemberPlan } from "@/components/auth/useMemberPlan";

export function AdminRacingSettingsLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { isAdmin, loading } = useMemberPlan();
  if (loading || !isAdmin) return null;
  return (
    <Link href="/racing/settings" className={className}>
      {children}
    </Link>
  );
}

export function useIsAdminRacingSettingsVisible() {
  const { isAdmin, loading } = useMemberPlan();
  return { visible: isAdmin && !loading, loading };
}