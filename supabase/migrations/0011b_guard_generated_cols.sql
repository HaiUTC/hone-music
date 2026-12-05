-- Hone: sửa guard_track_update cho cột sinh `lyrics_fold` (0011). Chạy sau 0011. Chạy lại được.
--
-- Lỗi: trigger so sánh to_jsonb(new) với to_jsonb(old). Trong trigger BEFORE UPDATE, cột sinh (stored generated) của NEW
-- CHƯA được tính lại → với bài có lyrics, new.lyrics_fold ≠ old.lyrics_fold → chủ bài Suno bấm đổi is_public bị chặn
-- ("owner can only change is_public"). Bỏ lyrics_fold khỏi phép so sánh: nó chỉ là dẫn xuất của `lyrics`, mà `lyrics`
-- vẫn được so sánh nên user thường vẫn KHÔNG sửa được lyric. Mọi cột khác (title, access, …) vẫn được bảo vệ như cũ.
create or replace function guard_track_update() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not is_admin()
     and (to_jsonb(new) - 'is_public' - 'lyrics_fold') <> (to_jsonb(old) - 'is_public' - 'lyrics_fold') then
    raise exception 'owner can only change is_public';
  end if;
  return new;
end $$;
