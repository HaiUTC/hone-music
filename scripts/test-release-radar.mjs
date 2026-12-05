// Release Radar: chọn bài (thuần) + truy vấn với Supabase GIẢ (không DB thật). Chạy: node scripts/test-release-radar.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
import { fakeSb } from "./lib/fake-sb.mjs";
const { pickRadar, describeArtists, RADAR } = await import("../src/use-cases/recommend/release-radar.ts");
const { releaseRadarFor } = await import("../src/use-cases/recommend/release-radar-query.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const NOW = new Date("2026-12-05T12:00:00Z");
const ago = (d) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const R = (id, artistId, d) => ({ id, artistId, createdAt: ago(d) });
const ids = (p) => p.ids.join();

// ── pickRadar
const rows = [R("a-old", "A", 20), R("b1", "B", 1), R("a1", "A", 3), R("a2", "A", 10), R("suno", null, 0.5), R("c1", "C", 5)];
check("followed: chỉ bài của nghệ sĩ đang follow trong 14 ngày, mới nhất trước", (() => { const p = pickRadar(rows, ["A"], NOW); return p.source === "followed" && ids(p) === "a1,a2"; })());
check("followed nhiều nghệ sĩ: trộn theo độ mới", ids(pickRadar(rows, ["A", "B"], NOW)) === "b1,a1,a2");
check("đúng 14 ngày vẫn tính; quá 14 ngày một giây thì không", pickRadar([R("x", "A", 14)], ["A"], NOW).source === "followed" && pickRadar([{ id: "x", artistId: "A", createdAt: new Date(NOW.getTime() - 14 * 86_400_000 - 1000).toISOString() }], ["A"], NOW).source === "new");
check("chưa follow ai → 'new': bài mới nhất của mọi nghệ sĩ", (() => { const p = pickRadar(rows, [], NOW); return p.source === "new" && ids(p) === "b1,a1,c1,a2,a-old"; })());
check("follow nhưng nghệ sĩ không có bài mới (chỉ có bài cũ) → 'new'", (() => { const p = pickRadar(rows, ["Z"], NOW); return p.source === "new" && p.ids.length === 5; })());
check("bài không có nghệ sĩ (Suno của user) bị loại ở cả hai chế độ", !ids(pickRadar(rows, ["A"], NOW)).includes("suno") && !ids(pickRadar(rows, [], NOW)).includes("suno"));
check("ngày hỏng bị bỏ; id trùng chỉ một lần", (() => { const p = pickRadar([{ id: "bad", artistId: "A", createdAt: "rác" }, R("d", "A", 1), R("d", "A", 2)], ["A"], NOW); return ids(p) === "d"; })());
check("không có bài nào → 'new' rỗng, không lỗi", (() => { const p = pickRadar([], ["A"], NOW); return p.source === "new" && p.ids.length === 0; })());
check("giới hạn: mặc định 30; tuỳ chỉnh được; 0 → rỗng", (() => { const many = Array.from({ length: 50 }, (_, i) => R(`t${i}`, "A", i / 10)); return pickRadar(many, ["A"], NOW).ids.length === RADAR.limit && pickRadar(many, ["A"], NOW, { limit: 3 }).ids.length === 3 && pickRadar(many, ["A"], NOW, { limit: 0 }).ids.length === 0; })());
check("cùng thời điểm → giữ thứ tự đầu vào (ổn định)", ids(pickRadar([R("p", "A", 1), R("q", "A", 1)], ["A"], NOW)) === "p,q");
check("không sửa đầu vào", (() => { const copy = [...rows], f = ["A"]; pickRadar(rows, f, NOW); return rows.every((r, i) => r === copy[i]) && f.length === 1; })());

check("describeArtists: 0 / 1 / 2 / 3+ tên", describeArtists([]) === "" && describeArtists(["Vũ"]) === "Vũ" && describeArtists(["Vũ", "JustaTee"]) === "Vũ and JustaTee" && describeArtists(["Vũ", "JustaTee", "Mono"]) === "Vũ, JustaTee and more");
check("describeArtists: bỏ trùng + tên rỗng", describeArtists(["Vũ", "Vũ", " ", "Vũ "]) === "Vũ" && describeArtists(["A", "A", "B"]) === "A and B");

// ── releaseRadarFor với Supabase giả
const T = (id, artist, d, name = `artist ${artist}`) => ({ id, title: id, audio_key: `tracks/${id}/x.mp3`, cover_key: `covers/${id}.jpg`, duration: 100, access: "free", artist_id: artist, owner_id: artist ? null : "u9", artists: artist ? { name } : null, created_at: ago(d) });
const db = () => ({
  tracks: [T("a-old", "A", 20), T("b1", "B", 1), T("a1", "A", 3), T("suno", null, 0.5)],
  artist_follows: [{ user_id: "u1", artist_id: "A" }, { user_id: "u2", artist_id: "B" }, { user_id: "u3", artist_id: "Z" }],
  public_profiles: [{ id: "u9", display_name: "Suno Fan" }],
});
const radar = (user, d = db(), opts) => releaseRadarFor(fakeSb(d, opts), user, NOW);
{
  const r = await radar("u1");
  check("u1 follow A: chỉ a1 (a-old quá 14 ngày, b1 không follow)", r.source === "followed" && r.tracks.map((t) => t.id).join() === "a1", r.tracks.map((t) => t.id).join());
  check("trả ListTrack đủ trường + tên nghệ sĩ cho mô tả", r.tracks[0].title === "a1" && r.tracks[0].artist === "artist A" && typeof r.tracks[0].src === "string" && r.artists.join() === "artist A");
}
check("u2 follow B: b1 (follow của người khác không lẫn vào)", await radar("u2").then((r) => r.source === "followed" && r.tracks.map((t) => t.id).join() === "b1"));
check("u3 follow nghệ sĩ không có bài → 'new': b1, a1, a-old (không có Suno)", await radar("u3").then((r) => r.source === "new" && r.tracks.map((t) => t.id).join() === "b1,a1,a-old"));
check("chưa follow ai → 'new'", await radar("nobody").then((r) => r.source === "new" && r.tracks.length === 3));
check("catalog trống → rỗng, không lỗi", await radar("u1", { tracks: [], artist_follows: [], public_profiles: [] }).then((r) => r.tracks.length === 0 && r.artists.length === 0));
check("lỗi DB được ném ra", await radar("u1", db(), { fail: { artist_follows: "boom" } }).then(() => false, (e) => /boom/.test(e.message)) && await radar("u1", db(), { fail: { tracks: "boom2" } }).then(() => false, (e) => /boom2/.test(e.message)));
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
