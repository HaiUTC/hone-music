// Tạo playlist từ danh sách bài (Save mix / AI Playlist) với Supabase GIẢ. Chạy: node scripts/test-save-mix.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { createPlaylistWithTracks } = await import("../src/use-cases/recommend/save-mix.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const NOW = new Date("2026-12-05T12:00:00.000Z");
const fresh = () => ({ playlists: [], playlist_tracks: [] });

{
  const db = fresh(), sb = fakeSb(db);
  const r = await createPlaylistWithTracks(sb, "u1", { name: "  Chill   Mix ", description: " Vũ and more ", trackIds: ["a", "b", "c"] }, { now: NOW });
  check("thành công → trả id playlist", "id" in r && db.playlists.length === 1 && db.playlists[0].id === r.id);
  check("playlist PRIVATE của người gọi, tên gọn khoảng trắng, mô tả cắt viền", db.playlists[0].owner_id === "u1" && db.playlists[0].is_public === false && db.playlists[0].name === "Chill Mix" && db.playlists[0].description === "Vũ and more");
  check("chèn đủ bài vào đúng playlist", db.playlist_tracks.length === 3 && db.playlist_tracks.every((t) => t.playlist_id === r.id) && db.playlist_tracks.map((t) => t.track_id).join() === "a,b,c");
  check("added_at tăng dần từng mili giây (giữ đúng thứ tự khi sắp theo added_at)", (() => { const t = db.playlist_tracks.map((x) => Date.parse(x.added_at)); return t[0] === NOW.getTime() && t[1] === t[0] + 1 && t[2] === t[0] + 2; })());
}
check("id bài trùng chỉ chèn một lần", await (async () => { const db = fresh(); await createPlaylistWithTracks(fakeSb(db), "u1", { name: "X", trackIds: ["a", "a", "b"] }, { now: NOW }); return db.playlist_tracks.length === 2; })());
check("mô tả rỗng / thiếu → null", await (async () => { const db = fresh(); await createPlaylistWithTracks(fakeSb(db), "u1", { name: "X", description: "   ", trackIds: ["a"] }, { now: NOW }); return db.playlists[0].description === null; })());
check("tên quá dài bị cắt 100; mô tả cắt 300", await (async () => { const db = fresh(); await createPlaylistWithTracks(fakeSb(db), "u1", { name: "n".repeat(300), description: "d".repeat(900), trackIds: ["a"] }, { now: NOW }); return db.playlists[0].name.length === 100 && db.playlists[0].description.length === 300; })());

{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db), "u1", { name: "   ", trackIds: ["a"] }, { now: NOW });
  check("tên rỗng → lỗi, KHÔNG tạo gì", "error" in r && db.playlists.length === 0);
}
{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db), "u1", { name: "X", trackIds: [] }, { now: NOW });
  check("không có bài → lỗi, KHÔNG tạo playlist rỗng", "error" in r && db.playlists.length === 0 && db.playlist_tracks.length === 0);
}
{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db, { fail: { playlists: { insert: "no perm" } } }), "u1", { name: "X", trackIds: ["a"] }, { now: NOW });
  check("tạo playlist lỗi → trả lỗi, không chèn bài", "error" in r && /no perm/.test(r.error) && db.playlist_tracks.length === 0);
}
{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db, { fail: { playlist_tracks: { insert: "fk boom" } } }), "u1", { name: "X", trackIds: ["a", "b"] }, { now: NOW });
  check("chèn bài lỗi → XOÁ playlist vừa tạo (không để playlist rỗng) và báo lỗi", "error" in r && /fk boom/.test(r.error) && db.playlists.length === 0 && db.playlist_tracks.length === 0);
}
{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db, { fail: { playlist_tracks: { insert: "fk boom" }, playlists: { delete: "cannot delete" } } }), "u1", { name: "X", trackIds: ["a"] }, { now: NOW });
  check("chèn lỗi VÀ xoá cũng lỗi → báo cả hai, không nuốt lỗi xoá", "error" in r && /fk boom/.test(r.error) && /cannot delete/.test(r.error));
}
{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db, { fail: { playlist_tracks: { insert: "fk boom" } }, noDelete: ["playlists"] }), "u1", { name: "X", trackIds: ["a"] }, { now: NOW });
  check("RLS không cho xoá (0 dòng, không có lỗi) → PHÁT HIỆN và báo lỗi, không im lặng để lại playlist rỗng", "error" in r && /fk boom/.test(r.error) && /couldn't clean up/.test(r.error) && /no permission/.test(r.error) && db.playlists.length === 1, JSON.stringify(r));
}
{
  const db = fresh(); const removed = [];
  const undo = async (id) => { removed.push(id); db.playlists = db.playlists.filter((p) => p.id !== id); return { error: null }; };
  const r = await createPlaylistWithTracks(fakeSb(db, { fail: { playlist_tracks: { insert: "fk boom" } }, noDelete: ["playlists"] }), "u1", { name: "X", trackIds: ["a"] }, { now: NOW, undo });
  check("có `undo` riêng (service role) → dùng nó để gỡ, playlist biến mất dù user không có quyền xoá", "error" in r && !/clean up/.test(r.error) && removed.length === 1 && db.playlists.length === 0, JSON.stringify(r));
}
{
  const db = fresh(), r = await createPlaylistWithTracks(fakeSb(db, { fail: { playlist_tracks: { insert: "fk boom" } } }), "u1", { name: "X", trackIds: ["a"] }, { now: NOW, undo: async () => ({ error: { message: "svc down" } }) });
  check("`undo` riêng cũng lỗi → báo cả hai lỗi", "error" in r && /fk boom/.test(r.error) && /svc down/.test(r.error));
}
check("không sửa danh sách bài đầu vào", await (async () => { const ids = ["a", "a", "b"]; await createPlaylistWithTracks(fakeSb(fresh()), "u1", { name: "X", trackIds: ids }, { now: NOW }); return ids.join() === "a,a,b"; })());
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
