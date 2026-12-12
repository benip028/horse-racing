import { isSupabaseAuthConfigured } from "@/lib/auth/config";
import { requireAdminMember } from "@/lib/auth/session";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isSupabaseAuthConfigured()) {
    await requireAdminMember("/account");
  }
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-6 border-b border-zinc-200 pb-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
          管理後台
        </p>
        <h1 className="mt-1 text-xl font-bold text-zinc-900 sm:text-2xl">
          會員與權限
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          調整方案等級、個別功能開關；變更須設定伺服器端的 Service Role
          金鑰。
        </p>
      </header>
      {children}
    </div>
  );
}