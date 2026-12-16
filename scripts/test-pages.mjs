// Kiểm tra trang /artist/[id] và /user/[id] với dữ liệu tạm (tự dọn). Cần server chạy ở $BASE (mặc định :3100).
// Chạy: node --env-file=.env.local scripts/test-pages.mjs
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const base = process.env.BASE ?? "http://localhost:3100";
const svc = createClient(url, key, { auth: { persistSession: false } });
const tag = Date.now();
let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const page = async (path, cookie) => { const r = await fetch(base + path, { redirect: "manual", headers: { cookie } }); return [r.status, await r.text()]; };
const mp3 = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3";

const ids = { users: [] };
try {
  const mk = async (l) => (await svc.auth.admin.createUser({ email: `pg-${l}-${tag}@example.com`, password: "Test-pg-9!x", email_confirm: true })).data.user;
  const A = await mk("a"), B = await mk("b"); ids.users.push(A.id, B.id);
  const jar = {};
  const sb = createServerClient(url, anon, { cookies: { getAll: () => [], setAll: (l) => l.forEach((c) => (jar[c.name] = c.value)) } });
  await sb.auth.signInWithPassword({ email: A.email, password: "Test-pg-9!x" });
  const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

  const { data: art } = await svc.from("artists").insert({ name: `Artist ${tag}`, bio: `Bio of ${tag}` }).select().single(); ids.artist = art.id;
  const { data: other } = await svc.from("artists").insert({ name: `Other ${tag}` }).select().single(); ids.other = other.id;
  const { data: [t1, t2] } = await svc.from("tracks").insert([
    { title: `First ${tag}`, artist_id: art.id, audio_key: mp3, duration: 125, source: "manual", is_public: true },
    { title: `Second ${tag}`, artist_id: art.id, audio_key: mp3, duration: 61, source: "manual", is_public: true },
  ]).select();
  // playlist admin chia sẻ (featured) và playlist public thường, cùng chứa bài của nghệ sĩ
  const { data: feat } = await svc.from("playlists").insert({ owner_id: B.id, name: `Featured ${tag}`, is_public: true, is_featured: true }).select().single();
  const { data: plain } = await svc.from("playlists").insert({ owner_id: B.id, name: `Plain ${tag}`, is_public: true }).select().single();
  await svc.from("playlist_tracks").insert([{ playlist_id: feat.id, track_id: t1.id }, { playlist_id: plain.id, track_id: t1.id }]);
  await svc.from("playlists").insert({ owner_id: B.id, name: `NoArtist ${tag}`, is_public: true, is_featured: true });
  const { data: sunos } = await svc.from("tracks").insert([
    { title: `Pub ${tag}`, owner_id: B.id, audio_key: mp3, duration: 10, source: "suno", is_public: true },
    { title: `Priv ${tag}`, owner_id: B.id, audio_key: mp3, duration: 10, source: "suno", is_public: false },
  ]).select();
  const pubSuno = sunos.find((t) => t.is_public);

  let [s, h] = await page(`/artist/${art.id}`, cookie);
  check("artist: 200 + tên + 2 bài", s === 200 && h.includes(`Artist ${tag}`) && h.includes(`First ${tag}`) && h.includes(`Second ${tag}`), s);
  check("artist: định dạng thời lượng 2:05 / 1:01", h.includes("2:05") && h.includes("1:01"));
  check("artist: heading Popular, không 'See more' khi ≤5 bài", h.includes("Popular") && !h.includes("See more"));
  check("artist: Discovered on chỉ có playlist featured chứa nghệ sĩ", h.includes("Discovered on") && h.includes(`Featured ${tag}`) && !h.includes(`Plain ${tag}`) && !h.includes(`NoArtist ${tag}`));
  check("artist: About có bio", h.includes("About") && h.includes(`Bio of ${tag}`));
  check("artist: Fans also like có nghệ sĩ khác, không có chính mình", h.includes("Fans also like") && h.includes(`Other ${tag}`) && (h.match(new RegExp(`Artist ${tag}`, "g")) ?? []).length >= 1 && !new RegExp(`href="/artist/${art.id}"`).test(h));
  check("artist: track mang artistHref → trang nghệ sĩ", h.includes(`artistHref\\":\\"/artist/${art.id}\\"`) || h.includes(`"artistHref":"/artist/${art.id}"`));
  check("artist: không có 'Show all'", !h.includes("Show all"));
  check("artist: ghi '2 songs'", h.includes("2 songs") || /2<!-- --> <!-- -->songs/.test(h));
  // Trang stream qua Suspense nên status vẫn 200; kiểm tra nội dung not-found + noindex.
  // noindex chỉ có khi thật sự là 404 (chữ "Couldn't find…" còn nằm sẵn trong dữ liệu nhúng của mọi trang)
  const notFound = (h) => /Couldn(&#x27;|')t find that page/.test(h) && h.includes("noindex");
  [s, h] = await page(`/nope-${tag}`, cookie); check("địa chỉ lạ → 404 thật + trang not-found của app", s === 404 && notFound(h), s);
  [s, h] = await page("/liked", cookie);
  check("loading: /liked có skeleton trong khung tĩnh; tiêu đề tab 'Liked Songs • Rhythm'", h.includes("data-skeleton") && h.includes("<title>Liked Songs • Rhythm</title>"));
  [s, h] = await page("/", cookie); check("loading: Home có skeleton trong khung tĩnh", h.includes("data-skeleton") && h.includes("<title>Rhythm — Music for everyone</title>"));
  [s, h] = await page("/search", cookie); check("tiêu đề tab Search", h.includes("<title>Search • Rhythm</title>"));
  [s, h] = await page("/recently-played", cookie); check("không còn trang /recently-played (đã chuyển thành tab trong Queue)", s === 404 || h.includes("noindex"), s);
  [s, h] = await page("/", cookie); check("sidebar không còn mục Recently played", !h.includes(">Recently played<"));
  [s, h] = await page("/artist/00000000-0000-0000-0000-00000000dead", cookie); check("artist không tồn tại → trang not-found", notFound(h));
  [s, h] = await page("/artist/not-a-uuid", cookie); check("artist id sai định dạng → trang not-found", notFound(h));
  [s, h] = await page(`/user/${B.id}`, cookie);
  check("user: thấy bài public", s === 200 && h.includes(`Pub ${tag}`), s);
  check("user: track mang artistHref → /user/id", h.includes(`/user/${B.id}`));
  check("user: KHÔNG thấy bài private của người khác", !h.includes(`Priv ${tag}`));
  [s, h] = await page(`/user/${A.id}`, cookie); check("user: trang của mình mở được (0 playlist public, không có khối Songs, có nút … sửa profile)", s === 200 && />0(<!-- -->)? Public /.test(h) && !h.includes("No songs yet") && h.includes('aria-label="More options"'), s);
  const q = (t, type = "") => page(`/search?q=${encodeURIComponent(t)}${type ? `&type=${type}` : ""}`, cookie);
  const top = (h) => h.match(/data-top="(\w+)"/)?.[1];
  [s, h] = await q(`Artist ${tag}`);
  check("search: nghệ sĩ khớp tên → top result là artist", s === 200 && top(h) === "artist" && h.includes(`Artist ${tag}`), top(h));
  check("search: top artist có 'Featuring' + playlist featured chứa nghệ sĩ", h.includes(`Featuring Artist ${tag}`) && h.includes(`Featured ${tag}`) && !h.includes(`Plain ${tag}`));
  check("search: top artist → liệt kê luôn bài của nghệ sĩ (dù tên bài không khớp từ khoá)", h.includes(`First ${tag}`) && h.includes(`Second ${tag}`) && h.includes(">Song<"));
  [s, h] = await q(`First ${tag}`);
  check("search: bài khớp tên → top result là song, hiện tên nghệ sĩ", top(h) === "song" && h.includes(`First ${tag}`) && h.includes(`Artist ${tag}`), top(h));
  check("search: có chip lọc", ["All", "Songs", "Artists", "Playlists"].every((c) => h.includes(`>${c}<`)) && !h.includes("Podcasts"));
  [s, h] = await q(`${tag}`);
  check("search: danh sách gộp có nhãn Song / Playlist / Artist", [">Song<", ">Playlist<", ">Artist<"].every((b) => h.includes(b)));
  [s, h] = await q(`Other ${tag}`); check("search: top result là artist khác", top(h) === "artist" && h.includes(`Other ${tag}`));
  [s, h] = await q(`Plain ${tag}`); check("search: top result là playlist public", top(h) === "playlist" && h.includes(`Plain ${tag}`));
  [s, h] = await q(`Priv ${tag}`); check("search: không lộ bài private của người khác", h.includes("No results found") && !top(h));
  [s, h] = await q(`pub ${tag}`); check("search: không phân biệt hoa thường + bài Suno public hiện tên chủ bài", top(h) === "song" && h.includes(`Pub ${tag}`) && h.includes(`pg-b-${tag}`));
  [s, h] = await q(`${tag}`, "songs"); check("search: lọc Songs chỉ có bài", h.includes(`First ${tag}`) && !h.includes(`Other ${tag}`) && !h.includes('data-top'));
  [s, h] = await q(`${tag}`, "artists"); check("search: lọc Artists chỉ có nghệ sĩ", h.includes(`Other ${tag}`) && !h.includes(`First ${tag}`));
  [s, h] = await q(`${tag}`, "playlists"); check("search: lọc Playlists chỉ có playlist", h.includes(`Plain ${tag}`) && !h.includes(`First ${tag}`));
  [s, h] = await q("100%_x"); check("search: ký tự % _ không làm lỗi/khớp bậy", s === 200 && h.includes("No results found"));
  // ── playlist (E1) ──
  const { data: mine } = await svc.from("playlists").insert({ owner_id: A.id, name: `Mine ${tag}`, description: `Desc ${tag}` }).select().single();
  await svc.from("playlist_tracks").insert([{ playlist_id: mine.id, track_id: t1.id }, { playlist_id: mine.id, track_id: pubSuno.id }]);
  const { data: theirsPriv } = await svc.from("playlists").insert({ owner_id: B.id, name: `TheirsPriv ${tag}` }).select().single();
  const { data: theirsPub } = await svc.from("playlists").insert({ owner_id: B.id, name: `TheirsPub ${tag}`, is_public: true }).select().single();
  [s, h] = await page(`/playlist/${mine.id}`, cookie);
  check("playlist: trang của mình — tên, mô tả, 'Private Playlist', 2 songs", s === 200 && h.includes(`Mine ${tag}`) && h.includes(`Desc ${tag}`) && h.includes("Private Playlist") && (/2<!-- --> <!-- -->songs/.test(h) || h.includes("2 songs")), s);
  check("playlist: có bài, kèm tên nghệ sĩ / chủ bài Suno", h.includes(`First ${tag}`) && h.includes(`Pub ${tag}`) && h.includes(`Artist ${tag}`));
  const flag = (h, k) => h.match(new RegExp(`${k}\\\\?":(true|false)`))?.[1];
  check("playlist: thành viên → isMember true, memberCount 1, có nút More options", flag(h, "isMember") === "true" && h.includes('aria-label="More options"') && /memberCount\\?":1/.test(h), `${flag(h, "isMember")}`);
  check("playlist: chủ có hàng nút Add + Name & details, không còn icon Add songs; có menu gỡ bài mỗi dòng", h.includes(">Add<") && h.includes("Name &amp; details") && !h.includes('aria-label="Add songs"') && h.includes("More options for First"), "");
  check("playlist: hàng tiêu đề # / Title / Date added (không có Album) + ngày thêm", h.includes("Date added") && h.includes(">Title<") && !h.includes("Album") && /[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(h));
  check("playlist: hiện chủ playlist là thành viên", h.includes(`pg-a-${tag}`));
  [s, h] = await page(`/playlist/${theirsPriv.id}`, cookie); check("playlist private của người khác → not-found", notFound(h));
  [s, h] = await page(`/playlist/${theirsPub.id}`, cookie); check("playlist public của người khác → xem được ('Public Playlist')", h.includes("Public Playlist") && h.includes(`TheirsPub ${tag}`));
  check("playlist public của người khác: không phải thành viên → chỉ có Share", flag(h, "isMember") === "false");
  [s, h] = await page("/", cookie);
  check("sidebar: có playlist mình là thành viên, không có playlist private của người khác", h.includes(`/playlist/${mine.id}`) && !h.includes(`/playlist/${theirsPriv.id}`) && !h.includes(`/playlist/${theirsPub.id}`));
  // ── Liked Songs (E5) ──
  [s, h] = await page("/liked", cookie);
  check("liked: chưa thích bài nào → trang + câu hướng dẫn", s === 200 && h.includes("Liked Songs") && h.includes("Songs you like will appear here"), s);
  await svc.from("likes").insert({ user_id: A.id, track_id: t1.id, created_at: "2026-01-01T00:00:00Z" });
  await svc.from("likes").insert({ user_id: A.id, track_id: pubSuno.id, created_at: "2026-02-01T00:00:00Z" });
  [s, h] = await page("/liked", cookie);
  check("liked: hiện bài đã thích, bài mới thích đứng trước, 2 songs", h.indexOf(`Pub ${tag}`) > 0 && h.indexOf(`Pub ${tag}`) < h.indexOf(`First ${tag}`) && (/2<!-- --> <!-- -->songs/.test(h) || h.includes("2 songs")));
  check("liked: có cột Date added với ngày thích", h.includes("Date added") && (h.includes("Feb 1, 2026") || h.includes("Jan 31, 2026")) && !h.includes("Album"));
  check("liked: mỗi dòng có tim", h.includes(`Save First ${tag} to Liked Songs`) && h.includes(`Save Pub ${tag} to Liked Songs`));
  [s, h] = await page("/", cookie); check("sidebar: có mục Liked Songs → /liked", h.includes('href="/liked"'));

  // ── popover "Add to playlist" (API track-saves) ──
  const saves = async (tid, c = cookie) => { const r = await fetch(`${base}/api/track-saves?trackId=${tid}`, { redirect: "manual", headers: { cookie: c } }); return [r.status, r.status === 200 ? await r.json() : null]; };
  let [ss, sv] = await saves(t1.id);
  const mineRow = sv?.playlists.find((p) => p.id === mine.id);
  check("track-saves: bài đã thích chưa, playlist của mình + số bài + đã chứa bài chưa", ss === 200 && sv.liked === true && mineRow?.count === 2 && mineRow.hasTrack === true, JSON.stringify(sv));
  check("track-saves: chỉ liệt kê playlist mình là thành viên", !sv.playlists.some((p) => p.id === theirsPriv.id || p.id === theirsPub.id));
  check("track-saves: likedCount = số bài đã thích", sv.likedCount === 2, sv.likedCount);
  [ss, sv] = await saves(t2.id); check("track-saves: bài chưa lưu ở đâu → liked false, hasTrack false", sv.liked === false && sv.playlists.find((p) => p.id === mine.id).hasTrack === false);
  [ss] = await saves("not-a-uuid"); check("track-saves: id sai → 400", ss === 400, ss);
  [ss] = await saves(t1.id, ""); check("track-saves: chưa đăng nhập → 307 /login", ss === 307, ss);

  // ── lời mời (E4) ──
  const code = async (pid) => (await svc.from("playlist_invites").select("code").eq("playlist_id", pid).single()).data.code;
  const [mineCode, privCode] = [await code(mine.id), await code(theirsPriv.id)];
  [s, h] = await page(`/playlist/${mine.id}`, cookie);
  check("invite: chủ playlist có mã mời trong trang (nút copy link)", h.includes(mineCode) && h.includes('aria-label="Invite collaborators"'));
  [s, h] = await page(`/playlist/${theirsPub.id}`, cookie);
  check("invite: người ngoài (playlist public) KHÔNG thấy mã mời", !h.includes(await code(theirsPub.id)) && !h.includes('aria-label="Invite collaborators"'));
  [s, h] = await page(`/invite/${privCode}`, cookie);
  check("invite: trang xem trước — tên playlist, người mời, nút Join", s === 200 && h.includes(`TheirsPriv ${tag}`) && h.includes(`pg-b-${tag}`) && h.includes("Join playlist"), s);
  [s, h] = await page(`/invite/${mineCode}`, cookie);
  check("invite: đã là thành viên → chuyển thẳng vào playlist", h.includes(`/playlist/${mine.id}`) && !h.includes("Join playlist"));
  [s, h] = await page(`/invite/00000000-0000-0000-0000-00000000dead`, cookie); check("invite: mã không tồn tại → báo không hợp lệ", h.includes("isn&#x27;t valid") || h.includes("isn't valid"));
  [s, h] = await page(`/invite/not-a-uuid`, cookie); check("invite: mã sai định dạng → báo không hợp lệ", h.includes("isn&#x27;t valid") || h.includes("isn't valid"));
  { const r = await fetch(`${base}/invite/${privCode}`, { redirect: "manual" });
    check("invite: chưa đăng nhập → trang chủ + modal đăng nhập, nhớ link mời", r.status === 307 && r.headers.get("location")?.endsWith(`/?auth=login&next=${encodeURIComponent(`/invite/${privCode}`)}`), r.headers.get("location")); }
  const prop = (t, k, v) => new RegExp(`\\\\?"${k}\\\\?":\\\\?"${v}\\\\?"`).test(t);
  [s, h] = await page(`/?auth=login&next=${encodeURIComponent(`/invite/${privCode}`)}`, "");
  check("modal đăng nhập tự mở và giữ next = link mời (đăng nhập + Google dùng chung next)", s === 200 && prop(h, "mode", "login") && prop(h, "next", `/invite/${privCode}`), s);

  [s, h] = await page(`/playlist/00000000-0000-0000-0000-00000000dead`, cookie); check("playlist không tồn tại → not-found", notFound(h));

  // gợi ý cho popover
  const sug = async (t) => JSON.parse((await page(`/api/suggest?q=${encodeURIComponent(t)}`, cookie))[1]);
  let hits = await sug(`${tag}`);
  check("suggest: có đủ bài / nghệ sĩ / playlist, tối đa 8", ["song", "artist", "playlist"].every((k) => hits.some((x) => x.kind === k)) && hits.length <= 8, hits.map((x) => x.kind).join());
  check("suggest: không lộ bài private", !hits.some((x) => x.title.startsWith("Priv")));
  hits = await sug(`First ${tag}`); check("suggest: bài khớp mang track để phát + artistHref", hits[0]?.kind === "song" && hits[0].track?.src && hits[0].track.artistHref.startsWith("/artist/"));
  check("suggest: ô trống → []", (await sug("")).length === 0);
  let tr = JSON.parse((await page(`/api/tracks?artist=${art.id}`, cookie))[1]);
  check("tracks API: bài của nghệ sĩ, có src để phát", tr.length === 2 && tr.every((t) => t.src && t.artistHref === `/artist/${art.id}`), tr.length);
  tr = JSON.parse((await page("/api/tracks?artist=00000000-0000-0000-0000-00000000dead", cookie))[1]); check("tracks API: nghệ sĩ lạ → []", tr.length === 0);
  tr = JSON.parse((await page("/api/tracks", cookie))[1]); check("tracks API: thiếu tham số → []", tr.length === 0);
  [s] = await page("/api/tracks?artist=x", ""); check("tracks API: chưa đăng nhập → /login", s === 307, s);
  hits = JSON.parse((await page(`/api/suggest?kind=songs&q=${encodeURIComponent(tag)}`, cookie))[1]);
  check("suggest kind=songs: chỉ có bài hát, mang track", hits.length > 0 && hits.every((x) => x.kind === "song" && x.track), hits.map((x) => x.kind).join());
  [s] = await page("/api/suggest?q=x", ""); check("suggest: chưa đăng nhập → /login", s === 307, s);
  [s, h] = await page("/search", cookie); check("search: không có q → gợi ý", h.includes("Search for songs"));
  [s] = await page(`/artist/${art.id}`, ""); check("chưa đăng nhập → /login", s === 307, s);
} catch (e) { fails++; console.error("ERROR", e); }
finally {
  for (const id of ids.users) await svc.auth.admin.deleteUser(id);
  if (ids.artist) { await svc.from("tracks").delete().eq("artist_id", ids.artist); await svc.from("artists").delete().eq("id", ids.artist); }
  if (ids.other) await svc.from("artists").delete().eq("id", ids.other);
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
}
