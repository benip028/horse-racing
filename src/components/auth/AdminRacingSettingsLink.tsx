"use client";

import {
  AdminSettingsLink,
  useIsAdminSettingsVisible,
} from "@/components/auth/AdminSettingsLink";

export function AdminRacingSettingsLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <AdminSettingsLink href="/racing/settings" className={className}>
      {children}
    </AdminSettingsLink>
  );
}

export function useIsAdminRacingSettingsVisible() {
  return useIsAdminSettingsVisible();
}