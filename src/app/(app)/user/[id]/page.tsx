import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import PremiumTab from "@/components/premium-tab";
import UserProfileView from "@/components/user-profile-view";
import { supabaseServer } from "@/infra/supabase/server";
import { getWrapped } from "@/use-cases/analytics/get-wrapped";
import { parseWrappedKind } from "@/use-cases/analytics/wrapped-period";
import { parseProfileTab } from "@/use-cases/billing-paths";
import { getUserPage } from "@/use-cases/get-user-page";
import { userMeta, toMetadata } from "@/use-cases/get-page-meta";

async function Content({ params, searchParams }: { params: PageProps<"/user/[id]">["params"]; searchParams: PageProps<"/user/[id]">["searchParams"] }) {
  await connection();
  const page = await getUserPage((await params).id);
  if (!page) notFound();
  const sp = await searchParams;
  // tab Premium (gói + thanh toán) chỉ có ở hồ sơ CỦA CHÍNH MÌNH; người khác luôn thấy hồ sơ thường
  const tab = page.isMe ? parseProfileTab(sp.tab) : "profile";
  if (tab === "premium") return <UserProfileView {...page} tab="premium" premium={<PremiumTab userId={page.id} searchParams={sp} />} />;
  // Wrapped chỉ tính + gửi xuống khi xem hồ sơ CỦA CHÍNH MÌNH (RPC không nhận user id); Free nhận bản đã cắt ở server
  const wrapped = page.isMe ? await getWrapped(await supabaseServer(), parseWrappedKind(sp.wrapped), page.viewerPremium) : undefined;
  return <UserProfileView {...page} wrapped={wrapped} />;
}

export async function generateMetadata({ params }: PageProps<"/user/[id]">) {
  const { id } = await params;
  return toMetadata(await userMeta(id), `/user/${id}`, "profile");
}

export default function UserPage(props: PageProps<"/user/[id]">) {
  return <Suspense fallback={<PageSkeleton round />}><Content params={props.params} searchParams={props.searchParams} /></Suspense>;
}
