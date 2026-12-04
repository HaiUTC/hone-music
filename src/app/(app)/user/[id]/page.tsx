import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { connection } from "next/server";
import UserProfileView from "@/components/user-profile-view";
import { getUserPage } from "@/use-cases/get-user-page";
import { userMeta, toMetadata } from "@/use-cases/get-page-meta";

async function Content({ params }: { params: PageProps<"/user/[id]">["params"] }) {
  await connection();
  const page = await getUserPage((await params).id);
  if (!page) notFound();
  return <UserProfileView {...page} />;
}

export async function generateMetadata({ params }: PageProps<"/user/[id]">) {
  const { id } = await params;
  return toMetadata(await userMeta(id), `/user/${id}`, "profile");
}

export default function UserPage(props: PageProps<"/user/[id]">) {
  return <Suspense fallback={<PageSkeleton round />}><Content params={props.params} /></Suspense>;
}
