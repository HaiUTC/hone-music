import type { ReactNode } from "react";
import { LEGAL_UPDATED, SUPPORT_EMAIL } from "@/infra/site";

/** Một trang pháp lý: tiêu đề, ngày cập nhật, các mục có tiêu đề, dòng liên hệ (chỉ khi đã đặt NEXT_PUBLIC_SUPPORT_EMAIL). */
export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="space-y-8 text-[15px] leading-relaxed text-white/85 [&_a]:font-bold [&_a]:underline [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_ul]:mt-2 [&_ul]:space-y-1">
      <header>
        <h1 className="text-4xl font-black text-white">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {LEGAL_UPDATED}</p>
      </header>
      {children}
      {SUPPORT_EMAIL && (
        <section>
          <h2>Contact</h2>
          <p>Questions about this page? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
        </section>
      )}
    </article>
  );
}
