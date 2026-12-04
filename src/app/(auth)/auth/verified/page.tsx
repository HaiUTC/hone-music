import { Suspense } from "react";
import AuthDone from "@/components/auth-done";
import { safeNext } from "@/use-cases/safe-next";

async function Content({ searchParams }: { searchParams: PageProps<"/auth/verified">["searchParams"] }) {
  const next = safeNext((await searchParams).next);
  return <AuthDone title="Email confirmed" next={next} text={next === "/" ? "Your account is confirmed. You can close this tab and log in again." : "Your account is confirmed. Log in to continue where you left off."} />;
}

export const metadata = { title: "Email confirmed", robots: { index: false } };

export default function Verified(props: PageProps<"/auth/verified">) {
  return <Suspense><Content searchParams={props.searchParams} /></Suspense>;
}
