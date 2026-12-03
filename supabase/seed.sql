-- Dữ liệu mẫu (idempotent). audio_key dùng URL mp3 mẫu tuyệt đối; thay bằng key R2 thật khi có bucket.
insert into artists (id, name, bio) values
  ('00000000-0000-0000-0000-0000000000a1', 'Demo Artist One', 'Nghệ sĩ mẫu số 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'Demo Artist Two', 'Nghệ sĩ mẫu số 2')
on conflict (id) do nothing;

insert into tracks (id, title, artist_id, audio_key, duration, source, is_public) values
  ('00000000-0000-0000-0000-0000000000b1', 'Demo Song 1', '00000000-0000-0000-0000-0000000000a1', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', 372, 'manual', true),
  ('00000000-0000-0000-0000-0000000000b2', 'Demo Song 2', '00000000-0000-0000-0000-0000000000a1', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', 425, 'manual', true),
  ('00000000-0000-0000-0000-0000000000b3', 'Demo Song 3', '00000000-0000-0000-0000-0000000000a2', 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3', 345, 'manual', true)
on conflict (id) do nothing;

-- Cấp quyền admin cho tài khoản của bạn (sau khi đã đăng ký):
-- update profiles set role = 'admin' where email = 'you@example.com';
