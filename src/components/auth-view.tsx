"use client";

import { useActionState, useState } from "react";
import { forgotPassword, resetPassword, signIn, signInWithGoogle, signUp, type FormState } from "@/app/(auth)/actions";
import { MusicNotes } from "@phosphor-icons/react/dist/ssr";

export type AuthMode = "login" | "signup" | "forgot" | "reset";

const input = "w-full rounded-md bg-transparent px-3.5 py-3.5 text-base text-white outline-none ring-1 ring-[#727272] placeholder:text-[#8a8a8a] hover:ring-white focus:ring-2 focus:ring-white";
const primary = "w-full rounded-full bg-[#3be477] py-3.5 text-base font-bold text-black hover:scale-[1.02] hover:bg-[#1ed760] active:scale-100 disabled:opacity-50 disabled:hover:scale-100";
const outline = "flex w-full items-center justify-center gap-3 rounded-full py-3 text-base font-bold ring-1 ring-[#727272] hover:ring-white";
const linkBtn = "font-bold text-white hover:underline";

const COPY: Record<AuthMode, { title: string; submit: string }> = {
  login: { title: "Welcome back", submit: "Log in" },
  signup: { title: "Sign up to start listening", submit: "Sign up" },
  forgot: { title: "Reset your password", submit: "Send reset link" },
  reset: { title: "Set a new password", submit: "Update password" },
};
const ACTIONS = { login: signIn, signup: signUp, forgot: forgotPassword, reset: resetPassword };

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-6" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

const Mark = () => (
  <span className="flex size-12 items-center justify-center rounded-full bg-brand text-black"><MusicNotes weight="fill" size={26} /></span>
);

/**
 * Một view cho cả đăng nhập / đăng ký / quên mật khẩu / đặt mật khẩu mới.
 * Đổi giữa các view bằng state, KHÔNG chuyển trang. `next` = trang quay lại sau khi đăng nhập.
 */
export default function AuthView({ initial = "login", next = "/", onClose }: { initial?: AuthMode; next?: string; onClose?: () => void }) {
  const [mode, setMode] = useState<AuthMode>(initial);
  return (
    <div className="flex h-full flex-col items-center overflow-y-auto px-6 pt-12 pb-10">
      <div className="w-full max-w-[22rem]">
        <div className="mb-8 flex justify-center">
          {onClose ? <button onClick={onClose} aria-label="Back to Rhythm"><Mark /></button> : <Mark />}
        </div>
        {/* key = mode → đổi view thì form (và state lỗi/thông báo) được làm mới */}
        <Form key={mode} mode={mode} next={next} go={setMode} />
      </div>
    </div>
  );
}

function Form({ mode, next, go }: { mode: AuthMode; next: string; go: (m: AuthMode) => void }) {
  const [state, run, pending] = useActionState<FormState, FormData>(ACTIONS[mode], {});
  const { title, submit } = COPY[mode];
  const social = mode === "login" || mode === "signup";
  const sent = !!state.message && (mode === "signup" || mode === "forgot");
  return (
    <>
      <h1 className="mb-8 text-center text-[2.5rem] leading-[1.1] font-extrabold tracking-tight">{title}</h1>
      <form action={run} className="space-y-5">
        <input type="hidden" name="next" value={next} />
        {mode !== "reset" && (
          <label className="block space-y-2 text-sm font-bold">
            Email address
            <input name="email" type="email" required autoFocus placeholder="name@domain.com" autoComplete="email" className={`${input} font-normal`} />
          </label>
        )}
        {mode !== "forgot" && (
          <label className="block space-y-2 text-sm font-bold">
            {mode === "reset" ? "New password" : "Password"}
            <input name="password" type="password" required minLength={6} autoFocus={mode === "reset"} placeholder="At least 6 characters" autoComplete={mode === "login" ? "current-password" : "new-password"} className={`${input} font-normal`} />
          </label>
        )}
        {state.error && <p role="alert" className="text-sm text-[#f3727f]">{state.error}</p>}
        {state.message && <p role="status" className="rounded-md bg-white/10 p-3 text-sm text-[#cfcfcf]">{state.message}</p>}
        {!sent && <button disabled={pending} className={primary}>{submit}</button>}
        {mode === "login" && <button type="button" onClick={() => go("forgot")} className={`${linkBtn} block w-full text-center text-sm`}>Forgot your password?</button>}
      </form>

      {social && (
        <>
          <p className="my-5 text-center text-base">or</p>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button className={outline}><GoogleIcon />{mode === "login" ? "Continue with Google" : "Sign up with Google"}</button>
          </form>
        </>
      )}

      <div className="mt-12 space-y-3 text-center">
        {mode === "login" && <><p className="text-base text-muted">Don&apos;t have an account?</p><button onClick={() => go("signup")} className={linkBtn}>Sign up</button></>}
        {mode === "signup" && <><p className="text-base text-muted">Already have an account?</p><button onClick={() => go("login")} className={linkBtn}>Log in</button></>}
        {mode === "forgot" && <button onClick={() => go("login")} className={linkBtn}>Back to log in</button>}
      </div>
    </>
  );
}
