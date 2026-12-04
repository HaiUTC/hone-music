/**
 * Chạy ở trình duyệt: xoá file tạm đã upload lên R2 nhưng chưa lưu (vì vừa chọn file khác thay thế).
 * `target` là phần định danh gửi kèm khi xin URL upload. Lỗi thì bỏ qua — file mồ côi chỉ tốn chỗ, không ảnh hưởng chức năng.
 */
export const discardUpload = (target: Record<string, string | boolean>, key?: string | null) => {
  if (!key) return;
  void fetch("/api/upload-url", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, key }) }).catch(() => undefined);
};
