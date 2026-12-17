import { randomUUID } from "node:crypto";
import { downloadFile } from "@/infra/download";
import { kieConfigured, kieCreateTask, kieGetTask } from "@/infra/kie";
import { deleteObject, presignSource, putObject } from "@/infra/r2";
import { SITE_URL } from "@/infra/site";
import { supabaseService } from "@/infra/supabase/service";
import type { AiMusicDeps } from "@/use-cases/ai-music/flow";
import { lyricsLines } from "@/use-cases/translate-lyrics-input";

/** Phụ thuộc thật của luồng nhạc AI (service role + kie.ai + R2). Test dùng bản giả ở scripts/test-ai-music-flow.mjs. */
export const aiMusicDeps = (): AiMusicDeps => ({
  svc: supabaseService(),
  kie: { configured: kieConfigured, createTask: kieCreateTask, getTask: kieGetTask },
  store: { put: putObject, remove: deleteObject },
  coverSource: async (trackId) => {
    const { data, error } = await supabaseService().from("tracks").select("title,lyrics,audio_key,duration").eq("id", trackId).eq("source", "manual").maybeSingle();
    if (error) throw new Error(`tracks: ${error.message}`);
    if (!data?.audio_key) return null;
    return { title: data.title as string, lyrics: lyricsLines((data.lyrics as string | null) ?? "").join("\n").trim(), url: await presignSource(data.audio_key as string), duration: (data.duration as number) ?? 0 };
  },
  download: downloadFile,
  newId: randomUUID,
  now: Date.now,
  callbackUrl: `${SITE_URL}/api/ai-music/callback`,
});
