# Hone — web stream nhạc kiểu Spotify

Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind 4 · Supabase (Auth / Postgres / RLS) · Cloudflare R2 (nhạc + ảnh) · Resend SMTP.

## Chạy local

```bash
nvm use            # Node 24 (xem .nvmrc)
pnpm install
cp .env.example .env.local   # điền khoá Supabase + R2
pnpm dev           # http://localhost:3000
```

Chạy lần lượt các file trong `supabase/migrations/` (0001 → 0003) rồi (tuỳ chọn) `supabase/seed.sql` trong Supabase SQL Editor.

## Kiểm tra

```bash
pnpm lint && pnpm build
node --env-file=.env.local scripts/test-rls.mjs      # RLS / trigger trên Supabase thật (tự dọn dữ liệu)
node --env-file=.env.local scripts/test-r2.mjs       # presign → PUT → đọc công khai → CORS
pnpm start -p 3100 &                                  # rồi chạy test-pages / test-guard / test-cover-flow
```

Các script `scripts/test-*.mjs` còn lại là test logic thuần (chạy bằng `node scripts/<tên>.mjs`, Node ≥ 22.18).

## Cấu trúc

`src/domain` (type) · `src/use-cases` (logic, mỗi file một việc) · `src/infra` (Supabase, R2) · `src/app` (route, server action) · `src/components` · `src/stores` (Zustand + IndexedDB).

Tiến độ, quyết định và nợ kỹ thuật: [`history/TASKS.md`](history/TASKS.md), [`history/LOG.md`](history/LOG.md).
