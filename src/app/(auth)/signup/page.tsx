import Link from "next/link";
import AuthForm from "@/components/auth-form";
import { signInWithGoogle, signUp } from "../actions";

export default function Signup() {
  return (
    <div className="w-full max-w-sm space-y-3">
      <AuthForm title="Sign up" submit="Sign up" action={signUp} />
      <form action={signInWithGoogle}>
        <button className="w-full rounded-full border border-zinc-600 py-2 font-bold hover:border-white">Sign up with Google</button>
      </form>
      <p className="text-center text-sm text-zinc-400">
        Already have an account? <Link href="/login" className="text-white underline">Log in</Link>
      </p>
    </div>
  );
}
