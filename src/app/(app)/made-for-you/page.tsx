import { Suspense } from "react";
import { connection } from "next/server";
import CardRow from "@/components/card-row";
import { madeForYouItems } from "@/components/made-for-you";
import { CardRowSkeleton } from "@/components/skeleton";

async function Content() {
  await connection();
  const items = await madeForYouItems();
  return items.length
    ? <CardRow title="Made for you" items={items} wrap />
    : <p className="mt-8 px-2 text-muted">Nothing here yet. Follow some artists and listen to a few songs, then check back.</p>;
}

export const metadata = { title: "Made for you", robots: { index: false } };

export default function MadeForYouPage() {
  return <div className="p-5"><Suspense fallback={<CardRowSkeleton />}><Content /></Suspense></div>;
}
