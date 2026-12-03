"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(auth)/actions";

type Props = {
  title: string;
  submit: string;
  action: (s: FormState, f: FormData) => Promise<FormState>;
  email?: boolean;
  password?: boolean;
  next?: string;
  children?: React.ReactNode;
};

export default function AuthForm({ title, submit, action, email = true, password = true, next, children }: Props) {
  const [state, run, pending] = useActionState(action, {});
  const input = "w-full rounded bg-zinc-800 px-3 py-2 outline-none ring-1 ring-zinc-700 focus:ring-white";
  return (
    <form action={run} className="w-full max-w-sm space-y-4 rounded-lg bg-zinc-900 p-8">
      <h1 className="text-2xl font-bold">{title}</h1>
      {next && <input type="hidden" name="next" value={next} />}
      {email && <input name="email" type="email" required placeholder="Email" className={input} />}
      {password && <input name="password" type="password" required minLength={6} placeholder="Password" className={input} />}
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      {state.message && <p className="text-sm text-green-400">{state.message}</p>}
      <button disabled={pending} className="w-full rounded-full bg-green-500 py-2 font-bold text-black disabled:opacity-50">
        {submit}
      </button>
      {children}
    </form>
  );
}
