# horse-racing

香港賽馬會（HKJC）賽馬 V3.8 分析與足球模組 — Next.js 應用。

## 開發

```bash
npm install
cp .env.local.example .env.local   # 填入 Supabase 等變數
npm run dev
```

- 賽馬首頁：`/`（分析等：`/racing/analyze`…）
- 足球：`/football`

Supabase 請依序執行 `supabase/migrations/` 內 SQL。