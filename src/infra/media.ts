/** key trong R2 → URL công khai. URL tuyệt đối (http…) được giữ nguyên; null nếu chưa có file hoặc chưa cấu hình R2_PUBLIC_URL. */
export const mediaUrl = (key?: string | null) =>
  !key ? null : /^https?:\/\//.test(key) ? key : process.env.R2_PUBLIC_URL ? `${process.env.R2_PUBLIC_URL}/${key}` : null;
