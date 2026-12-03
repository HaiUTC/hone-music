import Link from "next/link";
import AuthForm from "@/components/auth-form";
import { forgotPassword } from "../actions";

export default function Forgot() {
  return (
    <AuthForm title="Reset password" submit="Send email" action={forgotPassword} password={false}>
      <Link href="/login" className="block text-sm text-zinc-400 hover:text-white">Back to log in</Link>
    </AuthForm>
  );
}
