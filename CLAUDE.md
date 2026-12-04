# Quy tắc bắt buộc cho Claude khi làm việc trong hone

## KHÔNG để rác test trên Supabase thật (Alex đã nhắc 2 lần — đừng để nhắc lần 3)
Supabase của hone là DB **thật** và là DB mà Alex đang dùng để xem app. Test tích hợp (`scripts/test-*.mjs`) tạo user / artist / track / playlist tạm trên chính DB đó, nên trong lúc test chạy (nhất là khi treo) Alex nhìn thấy artist / track rác.

1. **Chỉ chạy test tích hợp khi thật sự cần** (đổi logic DB / RLS / server action / luồng dữ liệu). Đổi UI thuần (chiều cao, màu, text, class) → chỉ `tsc` + eslint + build; **không** chạy test-follow / test-pages / test-all.
2. **Không chạy `test-all` / `pnpm test` trừ khi Alex yêu cầu**, và không chạy nền rồi bỏ đó. Chạy từng file test liên quan, ở foreground, có timeout.
3. **Tạo gì xoá ngay**: test đặt tên có `${tag}` (Date.now()), dọn trong `finally` (bài trước, nghệ sĩ sau vì FK), không nuốt lỗi xoá.
4. **Ngay sau mỗi lần chạy test có đụng DB**: chạy `node --env-file=.env.local scripts/clean-test-data.mjs --fail-if-found` và báo kết quả cho Alex. Test bị treo / bị kill → dọn ngay, không chờ.
5. Không seed dữ liệu demo / mẫu vào DB. Không tự tạo artist / track / playlist "cho thử".
6. Trước khi xoá "rác" theo lời Alex: liệt kê DB rồi chỉ xoá thứ chắc chắn do test tạo (tên có Date.now() / `@example.com`). Dữ liệu trông giống thật (tên artist, bài hát thật) thì hỏi lại, không tự xoá.
