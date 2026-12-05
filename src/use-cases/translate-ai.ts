import "server-only";
import { aiConfigured, aiModels, chatJson } from "@/infra/ai";
import type { TranslateAi } from "./translate-lyrics";
import { buildTranslateUser, TRANSLATE_SYSTEM, validateTranslation } from "./translate-lyrics-input";

/**
 * AI thật dịch một nhóm dòng. Không cấu hình AI → ném lỗi khi gọi (bản dịch đã lưu vẫn trả được; chỉ bài chưa dịch mới báo lỗi).
 * `chatJson` tự hỏi lại 1 lần nếu kết quả sai số dòng / sai kiểu; use-cases/translate-lyrics kiểm lại lần nữa trước khi lưu.
 */
export const translateAi: TranslateAi = async (texts, language) => {
  if (!aiConfigured()) throw new Error("AI is not configured");
  return chatJson({ system: TRANSLATE_SYSTEM, user: buildTranslateUser(texts, language), maxTokens: 4000 }, (raw) => validateTranslation(texts.length, raw), { timeoutMs: 45_000, maxRetries: 1 });
};

/** Tên model chat đã dùng (ghi vào bản dịch đã lưu). */
export const translateModel = () => aiModels().chat || null;
