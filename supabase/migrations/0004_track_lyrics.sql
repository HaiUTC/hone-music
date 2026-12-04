-- Hone: lyric cho bài hát (LRC có mốc thời gian hoặc văn bản thường). Chạy sau 0003. Chạy lại được.
-- lyrics_source: lrclib (lấy từ LRCLIB ở form admin) · manual (admin tự dán / upload .lrc) · suno (chữ lời từ Suno, phần G)

alter table tracks add column if not exists lyrics text;
alter table tracks add column if not exists lyrics_source text;

alter table tracks drop constraint if exists tracks_lyrics_check;
alter table tracks add constraint tracks_lyrics_check check (
  (lyrics is null and lyrics_source is null)
  or (lyrics is not null and length(lyrics) <= 51200 and lyrics_source in ('lrclib', 'manual', 'suno'))
);
