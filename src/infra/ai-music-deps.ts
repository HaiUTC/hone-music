import { randomUUID } from "node:crypto";
import { downloadFile } from "@/infra/download";
import { kieConfigured, kieCreateTask, kieGetTask } from "@/infra/kie";
import { deleteObject, putObject } from "@/infra/r2";
import { SITE_URL } from "@/infra/site";
import { supabaseService } from "@/infra/supabase/service";
import type { AiMusicDeps } from "@/use-cases/ai-music/flow";

/** Phụ thuộc thật của luồng nhạc AI (service role + kie.ai + R2). Test dùng bản giả ở scripts/test-ai-music-flow.mjs. */
export const aiMusicDeps = (): AiMusicDeps => ({
  svc: supabaseService(),
  kie: { configured: kieConfigured, createTask: kieCreateTask, getTask: kieGetTask },
  store: { put: putObject, remove: deleteObject },
  download: downloadFile,
  newId: randomUUID,
  now: Date.now,
  callbackUrl: `${SITE_URL}/api/ai-music/callback`,
});
