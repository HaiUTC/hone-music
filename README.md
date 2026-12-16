# Rhythm — web stream nhạc kiểu Spotify

Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind 4 · Supabase (Auth / Postgres / RLS) · Cloudflare R2 (nhạc + ảnh) · Resend SMTP.

## Chạy local

```bash
nvm use            # Node 24 (xem .nvmrc)
pnpm install
cp .env.example .env.local   # điền khoá Supabase + R2
pnpm dev           # http://localhost:3000
```

Chạy lần lượt các file trong `supabase/migrations/` (0001 → 0007) rồi (tuỳ chọn) `supabase/seed.sql` trong Supabase SQL Editor.

## Kiểm tra

```bash
pnpm lint && pnpm build
pnpm test:unit    # logic thuần (không cần mạng / .env.local), vài giây
pnpm test         # + Supabase / R2 thật + test trên app (tự bật `next start` :3100, cần đã `pnpm build`)
node --env-file=.env.local scripts/test-all.mjs --build   # build rồi chạy tất cả
```

Test tích hợp tạo dữ liệu tạm rồi tự dọn — nhưng DB là DB thật đang dùng, nên chỉ chạy khi cần và đọc `CLAUDE.md` (quy tắc không để rác). `test-auth-signup` (gửi mail thật qua Resend sandbox) chỉ chạy khi thêm `--with-auth`. Từng file chạy riêng được: `node --env-file=.env.local scripts/test-<tên>.mjs` (Node ≥ 22.18).

## Cấu trúc

`src/domain` (type) · `src/use-cases` (logic, mỗi file một việc) · `src/infra` (Supabase, R2) · `src/app` (route, server action) · `src/components` · `src/stores` (Zustand + IndexedDB).

Tiến độ, quyết định và nợ kỹ thuật: [`history/TASKS.md`](history/TASKS.md), [`history/LOG.md`](history/LOG.md).
