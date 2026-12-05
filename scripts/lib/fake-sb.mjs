// Supabase GIẢ (trong bộ nhớ) cho test use-case: không DB thật, không mạng. Đủ cho các chuỗi
//   from(t).select().eq().in().gte().gt().lte().overlaps().order().limit().maybeSingle()  (await trực tiếp được)  và  rpc(name, args).
// Bảng = mảng object thường. Cột join `artists(name)` thì cứ để sẵn object `artists` trong hàng.
// `rpc`: truyền vào object { tên: (args, db) => rows }.  `fail`: { tên bảng: "thông báo lỗi" } → truy vấn bảng đó trả error.
export function fakeSb(db, { rpc = {}, fail = {}, noDelete = [], defaults = {} } = {}) {
  const calls = [];
  return {
    db, calls,
    from(name) {
      const f = []; let order = null, max = Infinity, one = false, mode = "select", payload = null, single = false, conflict = null;
      const run = () => {
        calls.push(mode === "select" ? name : `${mode}:${name}`);
        const failMsg = typeof fail[name] === "object" ? fail[name][mode] : mode === "select" ? fail[name] : null;
        if (failMsg) return { data: null, error: { message: failMsg } };
        if (mode === "insert") {
          const rows = [].concat(payload).map((r, i) => ({ id: r.id ?? `${name}-${(db[name] ?? []).length + i + 1}`, ...(defaults[name]?.(i) ?? {}), ...r }));
          db[name] = [...(db[name] ?? []), ...rows];
          return { data: single ? rows[0] : rows, error: null };
        }
        if (mode === "upsert") {
          const keys = String(conflict ?? "id").split(",").map((k) => k.trim());
          for (const r of [].concat(payload)) {
            const at = (db[name] ?? []).findIndex((x) => keys.every((k) => x[k] === r[k]));
            if (at >= 0) Object.assign(db[name][at], r); else db[name] = [...(db[name] ?? []), { ...r }];
          }
          return { data: null, error: null };
        }
        if (mode === "update") {
          const hit = (db[name] ?? []).filter((r) => f.every((p) => p(r)));
          hit.forEach((r) => Object.assign(r, payload));
          return { data: hit.map((r) => ({ ...r })), error: null };
        }
        if (mode === "delete" && noDelete.includes(name)) return { data: [], error: null }; // như RLS không có policy xoá: 0 dòng, KHÔNG lỗi
        if (mode === "delete") {
          const gone = (db[name] ?? []).filter((r) => f.every((p) => p(r)));
          db[name] = (db[name] ?? []).filter((r) => !gone.includes(r));
          return { data: gone, error: null };
        }
        let rows = (db[name] ?? []).filter((r) => f.every((p) => p(r)));
        if (order) rows = [...rows].sort((a, b) => (a[order.k] < b[order.k] ? 1 : a[order.k] > b[order.k] ? -1 : 0) * (order.asc ? -1 : 1));
        rows = rows.slice(0, max);
        return { data: one ? rows[0] ?? null : rows, error: null };
      };
      const q = {
        select: () => q,
        eq: (k, v) => (f.push((r) => r[k] === v), q),
        in: (k, list) => (f.push((r) => list.includes(r[k])), q),
        gte: (k, v) => (f.push((r) => r[k] >= v), q),
        gt: (k, v) => (f.push((r) => r[k] > v), q),
        lte: (k, v) => (f.push((r) => r[k] <= v), q),
        overlaps: (k, arr) => (f.push((r) => Array.isArray(r[k]) && r[k].some((x) => arr.includes(x))), q),
        order: (k, o = {}) => ((order = { k, asc: o.ascending !== false }), q),
        limit: (n) => ((max = n), q),
        maybeSingle: async () => ((one = true), run()),
        single: () => ((single = true), q),
        insert: (rows) => ((mode = "insert"), (payload = rows), q),
        update: (rows) => ((mode = "update"), (payload = rows), q),
        upsert: (rows, o = {}) => ((mode = "upsert"), (payload = rows), (conflict = o.onConflict), q),
        delete: () => ((mode = "delete"), q),
        then: (res, rej) => Promise.resolve(run()).then(res, rej),
      };
      return q;
    },
    async rpc(name, args) {
      calls.push(`rpc:${name}`);
      if (fail[name]) return { data: null, error: { message: fail[name] } };
      if (!rpc[name]) return { data: null, error: { message: `rpc ${name} not faked` } };
      return { data: rpc[name](args, db), error: null };
    },
  };
}

/** Vector 1536 chiều (EMBED_DIM) từ vài thành phần đầu, phần còn lại 0. */
export const vec = (...c) => { const a = new Array(1536).fill(0); c.forEach((x, i) => (a[i] = x)); return a; };
export const lit = (v) => `[${v.join(",")}]`;
const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; } return na && nb ? d / Math.sqrt(na * nb) : 0; };

/** match_tracks giả: cosine thật trên db.track_embeddings (cột embedding là chuỗi "[…]" như PostgREST trả), lọc model + p_exclude, sắp giảm dần, cắt p_limit. */
export const fakeMatchTracks = (a, db) => {
  const q = JSON.parse(a.p_embedding), ex = new Set(a.p_exclude ?? []);
  return db.track_embeddings.filter((e) => e.model === a.p_model && !ex.has(e.track_id))
    .map((e) => ({ track_id: e.track_id, similarity: cos(q, JSON.parse(e.embedding)) }))
    .sort((x, y) => y.similarity - x.similarity).slice(0, a.p_limit);
};
