import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { joinFamily } from "@/app/(app)/family/actions";
import PendingButton from "@/components/pending-button";
import { supabaseServer } from "@/infra/supabase/server";
import { familyErrorMessage, parseFamilyError } from "@/use-cases/family-rules";
import { isInviteCode } from "@/use-cases/get-invite";
import { loginPath } from "@/use-cases/safe-next";

const STATE_TEXT: Record<string, string> = {
  used: "This invite link has already been used.",
  expired: "This invite link has expired.",
  inactive: "This Family plan is no longer active.",
  full: "This Family plan is full.",
};

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg bg-elevated p-8 text-center">{children}</div>
    </div>
  );
}

const HomeLink = ({ href = "/", label = "Go home" }: { href?: string; label?: string }) => (
  <Link href={href} className="mt-6 inline-block rounded-full bg-white px-6 py-3 font-bold text-black hover:scale-105">{label}</Link>
);

async function Content({ params, searchParams }: { params: PageProps<"/family/[code]">["params"]; searchParams: PageProps<"/family/[code]">["searchParams"] }) {
  await connection();
  const { code } = await params;
  const { error } = await searchParams;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect(loginPath(`/family/${code}`)); // proxy đã chuyển khách đi; dự phòng

  const row = isInviteCode(code) ? (await sb.rpc("family_invite_preview", { invite_code: code })).data?.[0] : null;
  if (!row) {
    return (
      <Card>
        <h1 className="text-2xl font-bold">This invite link isn&apos;t valid</h1>
        <p className="mt-2 text-sm text-muted">Ask the plan owner for a new link.</p>
        <HomeLink />
      </Card>
    );
  }

  const { data: mine } = await sb.from("family_members").select("owner_id").eq("member_id", user.id).maybeSingle();
  const known = typeof error === "string" ? parseFamilyError(error) : null;
  const problem = known ? familyErrorMessage(known) : mine ? familyErrorMessage("already_in_family") : STATE_TEXT[row.state as string];

  return (
    <Card>
      <p className="text-sm text-muted">{row.owner_name} invited you to their</p>
      <h1 className="my-2 text-3xl font-black">Rhythm Family plan</h1>
      <p className="text-sm text-muted">{row.seats_left} {row.seats_left === 1 ? "seat" : "seats"} left · Premium for everyone on the plan</p>
      {problem ? (
        <>
          <p role="alert" className="mt-6 text-sm font-bold text-red-300">{problem}</p>
          <HomeLink href={mine ? "/premium" : "/"} label={mine ? "Go to Premium" : "Go home"} />
        </>
      ) : (
        <form action={joinFamily.bind(null, code)} className="mt-6">
          <PendingButton pending="Joining…" className="w-full rounded-full bg-brand py-3 font-bold text-black hover:scale-105">Join Family</PendingButton>
          <p className="mt-3 text-xs text-muted">You can leave any time from Premium in your profile.</p>
        </form>
      )}
    </Card>
  );
}

export const metadata = { title: "Family invite", robots: { index: false } };

export default function FamilyInvitePage(props: PageProps<"/family/[code]">) {
  return (
    <Suspense fallback={<Card><div className="h-48 animate-pulse rounded bg-white/5" /></Card>}>
      <Content params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
