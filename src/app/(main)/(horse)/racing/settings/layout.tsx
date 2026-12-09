import { isSupabaseAuthConfigured } from "@/lib/auth/config";
import { requireAdminMember } from "@/lib/auth/session";

export default async function RacingSettingsAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isSupabaseAuthConfigured()) {
    await requireAdminMember();
  }
  return <>{children}</>;
}