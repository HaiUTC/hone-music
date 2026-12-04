import { Suspense } from "react";
import AuthView from "@/components/auth-view";
import { safeNext } from "@/use-cases/safe-next";

/** `?next=` giữ nguyên qua đăng ký (vd. người được mời đăng ký xong quay lại link mời). */
async function SignupView({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  return <AuthView initial="signup" next={safeNext((await searchParams).next)} />;
}

export default function Signup(props: PageProps<"/signup">) {
  return <Suspense><SignupView searchParams={props.searchParams} /></Suspense>;
}
