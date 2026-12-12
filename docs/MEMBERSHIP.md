# 會員與權限

## 方案

| plan | 說明 |
|------|------|
| `free` | 登入即可使用分析、覆盤、報告 |
| `pro` | 預留（手動在 Supabase 設定，尚未接 Stripe） |
| `admin` | 參數調整、資料同步 API |

功能矩陣實作於 `src/lib/auth/access.ts`。

## Supabase migrations

依序執行至 `014_protect_profiles_plan.sql`。`014` 會阻止使用者透過 API 自行修改 `profiles.plan`（僅 service role / SQL Editor 可改）。

管理員範例：`013_admin_benip028.sql`（請改為你的電郵）。

## 環境變數

- `NEXT_PUBLIC_REQUIRE_AUTH`：未設或 `true` 時須登入；本機可設 `false` 略過。
- `SYNC_API_SECRET`：選填；`POST` 同步 API 可帶 `x-sync-secret` 取代管理員 cookie（適合 cron）。

## 受保護路由

- **頁面**：`/racing/settings`、`/football/settings` → admin layout。
- **API**：middleware 對 `/api/*` 回 401（除 `/api/auth/signout`）；同步類路由另需 admin 或 sync secret。

## 管理員後台

- 路徑：`/admin/members`（僅 `plan = admin`）。
- API：`/api/admin/members`（GET 列表、POST 建立）、`/api/admin/members/[id]`（PATCH、DELETE）。
- 需要環境變數 **`SUPABASE_SERVICE_ROLE_KEY`**（伺服器專用，才能用 Auth Admin 與改 `plan`）。
- Migration **`015_profile_permissions.sql`**：`profiles.permissions` JSON（`allow` / `deny` 功能 id），覆寫方案預設。