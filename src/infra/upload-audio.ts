import { discardUpload } from "@/infra/discard-upload";
import { checkFaststart } from "@/use-cases/m4a";
import { checkMp3Tag } from "@/use-cases/mp3";
import type { TrackAccess } from "@/use-cases/track-key-access";
import { AUDIO_MAX_BYTES, parseAudioUpload } from "@/use-cases/track-upload";
import { UPLOAD_CACHE_CONTROL } from "@/use-cases/cover-upload";

const TYPE: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4" };

/** Độ dài (giây, làm tròn) đọc từ metadata của file; lỗi nếu trình duyệt không đọc được. */
function audioSeconds(file: File): Promise<number> {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (fn: () => void) => { URL.revokeObjectURL(url); fn(); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(() => (Number.isFinite(a.duration) && a.duration >= 1 ? ok(Math.round(a.duration)) : no(new Error("Couldn't read the audio length"))));
    a.onerror = () => done(() => no(new Error("Couldn't read this audio file")));
    a.src = url;
  });
}

/**
 * Chạy ở trình duyệt: kiểm tra file (mp3 / m4a ≤ 15 MB, mp3 không có thẻ ID3 quá nặng, m4a phải faststart) → đọc độ dài → xin URL → PUT lên R2.
 * `replacing` = key của file nhạc tạm đã upload lần trước (chưa lưu): upload mới xong thì xoá nó khỏi R2.
 * `access` quyết định thư mục + bucket của file (premium → bucket private); phải trùng access gửi lúc lưu bài.
 * Loại file theo đuôi (trình duyệt báo `file.type` không thống nhất cho m4a). Lỗi → throw Error với thông báo hiển thị được.
 */
export async function uploadAudio(file: File, trackId: string, replacing?: string | null, access: TrackAccess = "free"): Promise<{ key: string; duration: number }> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const contentType = TYPE[ext];
  const check = parseAudioUpload(contentType, file.size);
  if ("error" in check) throw new Error(file.size > AUDIO_MAX_BYTES ? check.error : "Use an MP3 or M4A file");
  if (ext === "m4a") {
    const read = async (o: number, n: number) => new Uint8Array(await file.slice(o, o + n).arrayBuffer());
    const fast = await checkFaststart(read, file.size);
    if (fast === "invalid") throw new Error("This doesn't look like a valid M4A file");
    if (fast === "slow") throw new Error("This M4A can't start playing quickly. Re-export it with “fast start” (web optimized) and try again");
  }
  if (ext === "mp3") {
    const tagError = checkMp3Tag(new Uint8Array(await file.slice(0, 10).arrayBuffer()));
    if (tagError) throw new Error(tagError);
  }
  const duration = await audioSeconds(file);
  const r = await fetch("/api/upload-url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ trackId, kind: "audio", contentType, size: file.size, access }) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Couldn't upload the audio");
  const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "content-type": contentType, "cache-control": UPLOAD_CACHE_CONTROL }, body: file });
  if (!put.ok) throw new Error("Couldn't upload the audio");
  discardUpload({ trackId, kind: "audio" }, replacing);
  return { key: data.key, duration };
}
