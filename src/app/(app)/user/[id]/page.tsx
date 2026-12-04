import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import ProfileView from "@/components/profile-view";
import { getUserPage } from "@/use-cases/get-user-page";

async function Content({ params }: { params: PageProps<"/user/[id]">["params"] }) {
  await connection();
  const page = await getUserPage((await params).id);
  if (!page) notFound();
  return <ProfileView {...page} heading="Songs" />;
}

export default function UserPage(props: PageProps<"/user/[id]">) {
  return <Suspense fallback={<PageSkeleton round />}><Content params={props.params} /></Suspense>;
}
