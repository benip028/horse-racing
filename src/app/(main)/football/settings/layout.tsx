import { isSupabaseAuthConfigured } from "@/lib/auth/config";
import { requireAdminMember } from "@/lib/auth/session";

export default async function FootballSettingsAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isSupabaseAuthConfigured()) {
    await requireAdminMember("/football/analyze");
  }
  return <>{children}</>;
}