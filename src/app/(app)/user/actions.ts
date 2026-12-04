"use server";

import { revalidatePath } from "next/cache";
import { deleteObject } from "@/infra/r2";
import { supabaseServer } from "@/infra/supabase/server";
import { isAvatarKey } from "@/use-cases/cover-upload";
import { parseProfileName, type ProfileInput } from "@/use-cases/profile-input";

type Result = { error?: string };

/** Sửa tên + avatar của chính mình (RLS: chỉ hàng của mình). Avatar cũ không còn dùng → xoá khỏi R2. */
export async function updateProfile(input: ProfileInput): Promise<Result> {
  const name = parseProfileName(input.name);
  if ("error" in name) return name;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Log in first" };
  if (input.avatarKey && !isAvatarKey(user.id, input.avatarKey)) return { error: "Invalid image" };

  const { data: before } = await sb.from("profiles").select("avatar_key").eq("id", user.id).maybeSingle();
  const changes = input.avatarKey === undefined ? { display_name: name.value } : { display_name: name.value, avatar_key: input.avatarKey };
  const { data, error } = await sb.from("profiles").update(changes).eq("id", user.id).select("id");
  if (error || !data?.length) return { error: "Couldn't save your profile" };

  const old = before?.avatar_key as string | null | undefined;
  if (old && input.avatarKey !== undefined && old !== input.avatarKey && isAvatarKey(user.id, old)) await deleteObject(old);
  revalidatePath("/", "layout"); // tên + avatar hiện ở header, sidebar, playlist…
  return {};
}
