"use client";

import StatusView from "@/components/status-view";

/** Lỗi bất ngờ khi vẽ một trang quản trị: giữ khung admin, cho thử lại. */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusView title="Something went wrong" text="We couldn't load this admin page. Try again.">
      <button onClick={reset} className="rounded-full bg-white/10 px-8 py-3 font-bold hover:bg-white/20">Try again</button>
    </StatusView>
  );
}
