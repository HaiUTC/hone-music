import "server-only";
import { aiConfigured, aiModels, chatJson, embed } from "@/infra/ai";
import { normalizeQuery } from "@/use-cases/embed-text";
import { queryCache } from "@/use-cases/semantic-search";
import { buildIntentUser, DEFAULT_INTENT, MOOD_INTENT_SYSTEM, validateIntent } from "./mood-intent";
import { buildNamingUser, NAMING_SYSTEM, validateNaming } from "./ai-playlist-input";
import type { NamingAi } from "./ai-playlist";
import type { QueueAi } from "./mood-queue";

/** AI thật cho hàng đợi mood. Chưa cấu hình → ai = null (mood queue rơi về tìm theo từ khoá). Dùng chung cache embedding của search. */
export function queueAi(): { model: string; ai: QueueAi | null } {
  const { embed: model } = aiModels();
  if (!aiConfigured()) return { model, ai: null };
  return {
    model,
    ai: {
      embed: (text) => queryCache.getOrCompute(model, normalizeQuery(text), async () => (await embed([normalizeQuery(text)], { timeoutMs: 8_000, maxRetries: 1 }))[0]),
      intent: async (prompt) => {
        try {
          return await chatJson({ system: MOOD_INTENT_SYSTEM, user: buildIntentUser(prompt), maxTokens: 200 }, validateIntent, { timeoutMs: 8_000, maxRetries: 1 });
        } catch {
          return DEFAULT_INTENT; // AI chậm / lỗi / trả rác: vẫn tìm được, chỉ không có mood + đường cong riêng
        }
      },
    },
  };
}

/** AI đặt tên playlist. Chưa cấu hình → null (dùng tên mặc định). */
export function namingAi(): NamingAi | null {
  if (!aiConfigured()) return null;
  return (prompt, titles) => chatJson({ system: NAMING_SYSTEM, user: buildNamingUser(prompt, titles), maxTokens: 200 }, validateNaming, { timeoutMs: 10_000, maxRetries: 1 });
}
