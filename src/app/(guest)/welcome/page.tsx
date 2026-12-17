import { Suspense } from "react";
import { connection } from "next/server";
import AutoOpenAuth from "@/components/auto-open-auth";
import GuestCardRow from "@/components/guest-card-row";
import GuestChartRow from "@/components/guest-chart-row";
import GuestRadioRow from "@/components/guest-radio-row";
import { GuestHomeSkeleton } from "@/components/skeleton";
import { safeNext } from "@/use-cases/safe-next";
import { listGuestHome } from "@/use-cases/list-guest-home";

/** Home cho khách. Người dùng không vào đường dẫn này: proxy rewrite `/` → `/welcome` khi chưa đăng nhập (URL vẫn là `/`). */
async function Sections() {
  await connection();
  const { songs, artists, playlists, charts, radios } = await listGuestHome();
  return (
    <>
      <GuestCardRow title="New songs" items={songs} />
      <GuestCardRow title="Popular artists" items={artists} round />
      <GuestChartRow charts={charts} />
      <GuestRadioRow radios={radios} />
      <GuestCardRow title="Featured playlists" items={playlists} />
    </>
  );
}

/** `?auth=login|signup|forgot` (+ `next`) → mở modal đăng nhập / đăng ký / quên mật khẩu. `next` luôn qua safeNext. */
async function AutoOpen({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const q = await searchParams;
  const mode = q.auth === "signup" || q.auth === "login" || q.auth === "forgot" ? q.auth : null;
  return mode ? <AutoOpenAuth mode={mode} next={safeNext(q.next)} /> : null;
}

// trang chủ của khách (URL thật là `/`): canonical riêng; og:url đã có ở root layout, trang con tự đặt url của mình
export const metadata = { alternates: { canonical: "/" } };

export default function Welcome(props: PageProps<"/welcome">) {
  return (
    <div className="p-5">
      <Suspense><AutoOpen searchParams={props.searchParams} /></Suspense>
      <Suspense fallback={<GuestHomeSkeleton />}><Sections /></Suspense>
    </div>
  );
}
