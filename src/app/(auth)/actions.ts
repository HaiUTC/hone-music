"use server";

import { redirect } from "next/navigation";
import { supabaseServer } from "@/infra/supabase/server";
import { safeNext, verifiedPath } from "@/use-cases/safe-next";

export type FormState = { error?: string; message?: string };
const site = process.env.NEXT_PUBLIC_SITE_URL;
const creds = (f: FormData) => ({ email: String(f.get("email") ?? ""), password: String(f.get("password") ?? "") });

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const { error } = await (await supabaseServer()).auth.signInWithPassword(creds(f));
  if (error) return { error: error.message };
  redirect(safeNext(f.get("next")));
}

export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  const { error } = await (await supabaseServer()).auth.signUp({
    ...creds(f),
    options: { emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(verifiedPath(safeNext(f.get("next"))))}` }, // next (vd. link mời) đi theo link xác nhận
  });
  // một câu trả lời chung cho mọi trường hợp (email mới / đã có tài khoản / đã dùng Google) để không lộ email nào đã đăng ký
  return error ? { error: error.message } : { message: "Check your email to confirm your account (look in Spam if you don't see it). If you already have an account with this email, log in instead, or use Forgot password." };
}

export async function forgotPassword(_: FormState, f: FormData): Promise<FormState> {
  const { error } = await (await supabaseServer()).auth.resetPasswordForEmail(creds(f).email, {
    redirectTo: `${site}/auth/callback?next=/reset-password`,
  });
  return error ? { error: error.message } : { message: "Password reset email sent (look in Spam if you don't see it)." };
}

export async function resetPassword(_: FormState, f: FormData): Promise<FormState> {
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ password: creds(f).password });
  if (error) return { error: error.message };
  await sb.auth.signOut({ scope: "local" }); // sign out this tab; user logs in again with the new password
  redirect("/auth/password-updated");
}

export async function signInWithGoogle(f: FormData) {
  const next = safeNext(f.get("next"));
  const { data, error } = await (await supabaseServer()).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${site}/auth/callback${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`,
      queryParams: { prompt: "select_account" }, // luôn hiện hộp chọn tài khoản Google, không tự vào bằng tài khoản đăng nhập trước đó
    },
  });
  if (error || !data.url) redirect("/?auth=login");
  redirect(data.url);
}

export async function signOut() {
  await (await supabaseServer()).auth.signOut();
  redirect("/"); // chưa đăng nhập → proxy hiện home của khách
}
