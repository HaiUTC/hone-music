/** Tải một file https về bộ nhớ (server). Chặn quá `maxBytes`, chặn sai loại nội dung. Lỗi → ném Error có mã ngắn (không chứa URL). */
export async function downloadFile(url: string, opts: { maxBytes: number; typePrefixes: string[]; timeoutMs?: number }): Promise<{ bytes: Uint8Array; contentType: string }> {
  if (!url.startsWith("https://")) throw new Error("download_not_https");
  const res = await fetch(url, { signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000), cache: "no-store" });
  if (!res.ok) throw new Error(`download_http_${res.status}`);
  const contentType = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!opts.typePrefixes.some((p) => contentType.startsWith(p)) && contentType !== "application/octet-stream") throw new Error("download_bad_type");
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > opts.maxBytes) throw new Error("download_too_large");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > opts.maxBytes) throw new Error(bytes.byteLength ? "download_too_large" : "download_empty");
  return { bytes, contentType };
}
