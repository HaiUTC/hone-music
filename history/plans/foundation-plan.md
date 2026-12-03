# Foundation

**Mục tiêu:** khung chạy được, deploy được, các client hạ tầng sẵn sàng.

**Đã chốt**
- Next.js App Router + TS + Tailwind, Server Actions, Zustand.
- Cấu trúc: `domain/` (type, interface) · `use-cases/` (mỗi use case 1 hàm) · `infra/` (supabase, r2, suno) · `app/`. Không class, không DI container.
- Supabase giữ dữ liệu cơ bản; R2 giữ nhạc và media.
- Hosting + DNS: Cloudflare.

**Cần bạn chuẩn bị:** Supabase URL + anon key + service key; R2 bucket + access key.

**Chưa bàn:** package manager, cách deploy Next lên Cloudflare, tên subdomain.

## Quy ước đặt tên
- Tên file luôn **kebab-case**: `auth-form.tsx`, `user-box.tsx`, `test-rls.mjs` (không `AuthForm.tsx`). Tên component/hàm bên trong file vẫn theo chuẩn TS (PascalCase / camelCase).
- Ngoại lệ: file đặc biệt của Next (`page.tsx`, `layout.tsx`, `route.ts`, `proxy.ts`).
