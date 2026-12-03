import Link from "next/link";
import { Suspense } from "react";
import AuthForm from "@/components/auth-form";
import { safeNext } from "@/use-cases/safe-next";
import { signIn, signInWithGoogle } from "../actions";

/** `?next=` = trang cần quay lại sau khi đăng nhập (vd. link mời playlist). */
async function LoginForms({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const next = safeNext((await searchParams).next);
  return (
    <>
      <AuthForm title="Log in" submit="Log in" action={signIn} next={next}>
        <Link href="/forgot-password" className="block text-sm text-zinc-400 hover:text-white">Forgot your password?</Link>
      </AuthForm>
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <button className="w-full rounded-full border border-zinc-600 py-2 font-bold hover:border-white">Continue with Google</button>
      </form>
    </>
  );
}

export default function Login(props: PageProps<"/login">) {
  return (
    <div className="w-full max-w-sm space-y-3">
      <Suspense><LoginForms searchParams={props.searchParams} /></Suspense>
      <p className="text-center text-sm text-zinc-400">
        Don&apos;t have an account? <Link href="/signup" className="text-white underline">Sign up</Link>
      </p>
    </div>
  );
}
