"use client";

import StatusView from "@/components/status-view";

/** Lỗi bất ngờ khi vẽ một trang: giữ nguyên khung app (nhạc vẫn phát), cho thử lại. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusView title="Something went wrong" text="We couldn't load this page. Try again, or head back home.">
      <button onClick={reset} className="rounded-full bg-white/10 px-8 py-3 font-bold hover:bg-white/20">Try again</button>
    </StatusView>
  );
}
