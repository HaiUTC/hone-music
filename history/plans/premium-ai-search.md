# Plan chi tiết 3/7 — Hạ tầng AI + Search thông minh (tên / lyric / ý nghĩa) + Gắn mood (K11, K12)

**Trạng thái:** bản 3 — ĐÃ DUYỆT (Alex, 2026-12-04): nhà cung cấp **OpenAI**, ngữ nghĩa chỉ khi Enter, **bỏ giới hạn tần suất (chỉ cache + cắt độ dài)**, cho phép chạy backfill. (Bản 2 — đã áp dụng quyết định của Alex (2026-12-04): **search ngữ nghĩa dùng cho TẤT CẢ user, kể cả Free, và KHÔNG tính credit / hạn mức token cho phần search**. Chờ Alex duyệt phần còn lại; chưa có dòng code nào.
**Vai trò:** nền cho cả đợt AI. Hàng đợi / playlist thông minh (plan 4) dùng lại **embedding, mood tag và hàm `match_tracks`** tạo ở đây.
**Ước lượng:** A hạ tầng AI ≈ 3h · B search Postgres (bỏ dấu, lyric, sai chính tả) ≈ 5h · C gắn mood + lập chỉ mục ≈ 5h · D search ngữ nghĩa (mọi user) ≈ 4h · test ≈ 3h → **≈ 20h**. **B tự đứng được** và sửa ngay lỗi "gõ `son tung` không ra `Sơn Tùng`", nên làm B trước.
**Phụ thuộc:** form admin sửa bài (plan 1 sửa `access`) cho C — chỉ thêm 1 dòng mount. Search **không** còn phụ thuộc `isPremium`.

## 0. Quyết định đã chốt / đầu vào từ Alex
- AI dùng **embedding + LLM của bên ngoài (không Claude)**, Alex đã có sẵn.
- **Search (cả tầng ngữ nghĩa) mở cho mọi user, kể cả Free; không có credit / hạn mức token cho search** (Alex, 2026-12-04). Hạn mức AI theo ngày chỉ còn áp cho các tính năng khác (hàng đợi mood, AI Playlist, DJ, dịch lyric, insight — plan 4 / 6 / 7).
- **4 biến môi trường** (đã thêm vào `.env.example` và `.env.local`, đang để trống, Alex điền): `AI_BASE_URL` · `AI_API_KEY` · `AI_EMBED_MODEL` · `AI_CHAT_MODEL`. **Không thêm biến nào khác** (số chiều vector xác định bằng script dò, mục 3).
- Giao thức giả định: **OpenAI-compatible** (`POST {BASE}/embeddings`, `POST {BASE}/chat/completions`). Script dò (mục 3) sẽ xác nhận; nếu nhà cung cấp của Alex không tương thích, sửa **một file** (`src/infra/ai.ts`).

## 1. Hiện trạng đã đọc
- **Search:** `findHits` (`src/use-cases/search.ts`) chạy 3 truy vấn `ilike %q%` song song trên `tracks.title`, `artists.name`, `playlists.name`; xếp hạng bằng JS (`score`: trùng / bắt đầu / chứa, rồi `KIND_ORDER`). **Không tìm lyric, không bỏ dấu, không chịu sai chính tả.** RLS tự lọc quyền xem.
- Hàm `fold()` (`filter-options.ts:2`: NFD, bỏ dấu, `đ→d`) **chỉ dùng phía client** để lọc danh sách nhỏ.
- **UI:** `search-box.tsx` gõ → debounce **200ms** → `GET /api/suggest` (mỗi lần gõ!); Enter → `/search?q=`; trang `search/page.tsx` (chip All / Songs / Artists / Playlists, `TopResult`, `ResultList`, "Featuring…"). `Hit` là kiểu chung (`kind, id, title, subtitle, href, image, track`).
- **Lyric:** cột `tracks.lyrics` (LRC có `[mm:ss.xx]` hoặc chữ thường, ≤ 50 KB). Có sẵn `parseLyrics()` (`parse-lrc.ts`) bỏ mốc thời gian / thẻ meta / thẻ từng-từ.
- `tracks` **không có** mood / genre / ngôn ngữ; chưa bật `unaccent`, `pg_trgm`, `pgvector`; không có SDK AI, không có key trong repo.
- `guard_track_update` (0001) chặn non-admin sửa cột lạ: cột **sinh tự động** (generated) cùng giá trị với bản cũ thì không làm guard báo lỗi.
- 10 bài thật (9 Vũ + 1 JustaTee) → catalog nhỏ; **quét toàn bảng vẫn nhanh**, nhưng schema thiết kế sẵn để lớn lên (index trigram + HNSW).
- Next 16 có `after()` (`next/server`) để chạy việc nền sau khi trả response — dùng cho lập chỉ mục sau khi admin lưu bài (**đọc docs trong `node_modules/next/dist/docs` trước khi dùng**).
- Quy tắc DB thật (`CLAUDE.md`): test **không gọi API AI thật**; script nào gọi API AI hoặc ghi dữ liệu dẫn xuất lên DB chỉ chạy foreground, có báo cáo (mục 9).

## 2. Quyết định thiết kế (đề xuất — Alex duyệt)
| # | Quyết định | Lý do |
|---|---|---|
| A1 | **Hai tầng search.** Tầng 1 (Postgres: bỏ dấu + trigram + lyric) và Tầng 2 (ngữ nghĩa bằng embedding) **đều cho mọi user, kể cả Free**. Tầng 2 chỉ chạy khi bấm **Enter** (trang `/search`), **không** chạy khi đang gõ | Popover gõ-là-gợi-ý phải nhanh và rẻ; embedding mỗi phím = tốn tiền + trễ |
| A2 | Hợp nhất kết quả bằng **RRF (Reciprocal Rank Fusion) trong TypeScript** (hàm thuần, test được) từ các danh sách: khớp tên/nghệ sĩ, khớp lyric, vector hồ sơ bài, vector đoạn lyric | Không phải viết thuật toán xếp hạng bằng SQL; dễ chỉnh |
| A3 | **Hai loại embedding:** (1) *hồ sơ bài* = tên + nghệ sĩ + tóm tắt + mood + chủ đề (trả lời "bài buồn nói về mưa"); (2) *đoạn lyric* (4–6 dòng, gối nhau) (trả lời "câu hát nhớ mang máng") | Nhúng nguyên cả lời bài làm loãng nghĩa → tìm câu hát kém; chia đoạn cho độ phủ tốt |
| A4 | Mood tag do **LLM đọc chữ** (tên, nghệ sĩ, lyric) — **không phân tích âm thanh**. Từ vựng mood **cố định**: chill, sad, romantic, happy, energetic, focus, party, nostalgic, angry, dreamy; kết quả luôn được kiểm / ép vào từ vựng; **admin sửa tay được và không bị ghi đè** khi lập chỉ mục lại | `energy` / `valence` suy từ lời chỉ là tín hiệu mềm; vẫn đủ cho hàng đợi theo mood, sai thì admin chỉnh |
| A5 | Nhà cung cấp là **OpenAI** → chốt **`EMBED_DIM = 1536`**: với model `text-embedding-3-*` client gửi thêm `dimensions: 1536` (small mặc định đã 1536; large rút gọn từ 3072 về 1536 vẫn chất lượng tốt, và vẫn dùng được HNSW ≤ 2000 chiều); `text-embedding-ada-002` vốn 1536. `scripts/ai-probe.mjs` **vẫn chạy 1 lần để xác nhận** (và in chiều thật nếu model lạ). Mỗi hàng lưu `model`; đổi model = lập chỉ mục lại (RPC chỉ so vector cùng `model`) | Hết phụ thuộc vào việc đoán số chiều; migration viết được ngay |
| A6 | Chat **không dùng** `response_format` / `temperature` (nhiều nhà cung cấp / model suy luận không hỗ trợ): ép JSON bằng prompt, parse **chịu lỗi** (bỏ ```` ``` ````, cắt phần thừa), kiểm schema, **thử lại 1 lần** | Chạy được trên nhiều nhà cung cấp OpenAI-compatible |
| A7 | **Search không có credit, không có hạn mức, không giới hạn tần suất** (Alex chốt). Chỉ còn 2 biện pháp kỹ thuật không ảnh hưởng người dùng: (1) **cache embedding của câu truy vấn** trong bộ nhớ server (khoá = model + câu đã chuẩn hoá, giữ 10 phút); (2) **cắt truy vấn ≤ 200 ký tự**. Bảng `ai_usage` + `consume_ai_quota` vẫn tạo ở đây cho **các tính năng AI khác** | Theo yêu cầu của Alex. **Rủi ro chấp nhận:** chi phí tăng theo lượng người tìm; phải theo dõi hoá đơn OpenAI (K15), và nếu bị lạm dụng thì thêm giới hạn sau |
| A8 | Key AI **chỉ ở server** (`import "server-only"` nếu Next hỗ trợ; kiểm khi làm). Query người dùng gõ **được gửi tới nhà cung cấp embedding** — ghi vào Privacy Policy (K15) | Bảo mật + minh bạch |

## 3. Phần A — Hạ tầng AI
### 3.1 File mới
| File | Việc |
|---|---|
| `src/infra/ai.ts` | `aiConfigured()` (đủ 4 biến), `embed(texts: string[]): Promise<number[][]>` (tự chia lô, thứ tự giữ nguyên), `chat({system, user, maxTokens}): Promise<string>`, `chatJson<T>(opts, validate): Promise<T>` (parse chịu lỗi + validate + retry 1 lần). Lỗi có kiểu `AiError { kind: 'not_configured'\|'rate_limited'\|'timeout'\|'bad_response'\|'upstream' }` |
| `src/use-cases/ai-quota.ts` | `consumeAiQuota(sb, userId, kind): Promise<{ok:true}\|{ok:false;reason:'limit'}>` + bảng hằng số hạn mức theo `kind` × gói (`isPremium`) |
| `src/use-cases/ai-json.ts` | Hàm thuần: tách JSON khỏi văn bản bọc, bỏ code fence, sửa lỗi nhỏ (dấu phẩy cuối) |
| `scripts/ai-probe.mjs` | Đọc 4 biến từ env; gọi `embeddings` 1 lần (in **số chiều**, model trả về) và `chat/completions` 1 lần (kiểm trả JSON, đo thời gian); in kết luận "tương thích / không". **Không ghi gì vào DB.** Alex (hoặc tôi sau khi Alex điền key) chạy 1 lần |
| `src/use-cases/ai-constants.ts` | `EMBED_DIM = 1536`, `EMBED_TEXT_MAX_CHARS`, `MOOD_VOCAB`, hằng số hạn mức |

### 3.2 Chi tiết `ai.ts`
- URL: `AI_BASE_URL` bỏ dấu `/` cuối; endpoint `${base}/embeddings`, `${base}/chat/completions`; header `Authorization: Bearer ${AI_API_KEY}`.
- Embedding: body `{model, input: string[]}`; sắp lại theo `index`; kiểm số vector = số input và chiều = `EMBED_DIM` (lệch → `bad_response` có thông báo rõ).
- Chat: body `{model, messages, max_tokens}`; nếu 400 báo `max_completion_tokens` → gửi lại với tham số đó (model mới); **không gửi `temperature`**. Với model suy luận, `maxTokens` mặc định rộng (≥ 2000) vì token suy luận ẩn tính vào hạn mức.
- Timeout: embedding 15s, chat 40s (`AbortController`); retry tối đa 2 lần với backoff cho `429` / `5xx` / lỗi mạng; **không retry 4xx khác**. Không log key, không log nội dung lyric.
- `aiConfigured()` false → mọi chỗ dùng phải **rơi về tầng 1**, không lỗi.

## 4. Phần B — Search Postgres (bỏ dấu + lyric + sai chính tả) — làm TRƯỚC
### 4.1 Migration `supabase/migrations/0011_search_base.sql` (idempotent)
- Extensions: `unaccent`, `pg_trgm` (schema `extensions` của Supabase; **xác minh cách gọi `unaccent` trong SQL Editor**).
- Hàm `public.fold_text(text) returns text` **IMMUTABLE** (bọc `unaccent`, thêm `đ/Đ → d`, `lower`, gộp khoảng trắng) — khớp hàm TS `fold()`; `public.strip_lrc(text)` IMMUTABLE (bỏ `[mm:ss.xx]`, `<mm:ss.xx>`, thẻ meta `[ti:..]`).
- `tracks.lyrics_fold text generated always as (public.fold_text(public.strip_lrc(lyrics))) stored` (null nếu không có lyric). Guard `tracks_guard_update` **không bị ảnh hưởng** (giá trị chỉ đổi khi `lyrics` đổi).
- Chỉ mục: GIN `gin_trgm_ops` trên `fold_text(tracks.title)`, `fold_text(artists.name)`, `fold_text(playlists.name)`, `tracks.lyrics_fold`.
- `ai_usage(user_id uuid → profiles on delete cascade, day date, kind text, count int, primary key(user_id, day, kind))` + RLS (user đọc của mình) + RPC `consume_ai_quota(p_kind text, p_limit int) returns boolean` (upsert nguyên tử, `security definer`, dùng `auth.uid()`; vượt hạn mức → `false`, không tăng). **Không dùng cho search.**
- RPC `search_catalog(p_q text, p_songs int, p_artists int, p_playlists int)` — **`security invoker`** (RLS vẫn lọc) trả các dòng `(kind, id, rank int, score real, snippet text)`:
  - `q = fold_text(p_q)`; `rank`: 0 = trùng hẳn, 1 = bắt đầu bằng, 2 = chứa (`like '%q%'`), 3 = gần đúng (`similarity` / `word_similarity` ≥ 0.3, **chỉ khi `length(q) ≥ 3`**); lyric: `rank` 4 nếu `lyrics_fold like '%q%'` (hoặc trigram), kèm `snippet` = **dòng lyric** chứa cụm đó.
  - Với truy vấn < 3 ký tự: chỉ tiền tố / chứa (trigram vô nghĩa).
  - Giới hạn số dòng theo tham số; `p_q` cắt ≤ 100 ký tự.
- Không sửa `guard_track_update`; không đổi RLS hiện có.

### 4.2 TypeScript
- `src/use-cases/search.ts`: `findHits` gọi RPC `search_catalog` (lấy `id + rank + snippet`), rồi nạp chi tiết bằng các select hiện có (`toListTrack`, `public_profiles`…) để **giữ nguyên hình dạng `Hit`** và hành vi RLS. Thêm `Hit.match?: { kind: 'lyric'|'semantic'; text: string }`. `suggest` / `suggestSongs` / `search` giữ chữ ký.
- `src/use-cases/search-rank.ts` (thuần): thứ tự cuối = `rank` rồi `KIND_ORDER` (như hiện nay) — giữ hành vi cũ cho truy vấn không dấu / không lỗi chính tả.
- **"Did you mean":** khi 0 kết quả hoặc chỉ kết quả `rank ≥ 3`, RPC phụ `suggest_correction(p_q)` trả tên (bài / nghệ sĩ) gần nhất theo trigram; trang search hiện dòng *"Did you mean **Lạ Lùng**?"* (link).
- UI: `search-box.tsx` popover hiện dòng lyric trùng (nhãn nhỏ "Lyrics" + trích dòng); `result-list.tsx` hiện `match.text` dưới tên bài; `search/page.tsx` hiện "Did you mean". `/api/suggest` giữ nguyên giao diện.

## 5. Phần C — Gắn mood + lập chỉ mục
### 5.1 Migration `supabase/migrations/0012_ai_tracks.sql` (`vector(1536)`)
- `create extension if not exists vector with schema extensions`.
- `track_ai_tags(track_id pk → tracks on delete cascade, moods text[] (≤3, ⊂ vocab), energy real check 0..1, valence real check 0..1, genres text[], language text, summary text (≤300), themes text[], source text check in ('llm','admin'), model text, content_hash text, tagged_at timestamptz)`.
- `track_embeddings(track_id pk → tracks on delete cascade, embedding vector(N), model text not null, content_hash text, updated_at)`; `lyric_chunks(track_id → tracks on delete cascade, idx int, text text, embedding vector(N), model text, primary key(track_id, idx))`.
- Index: HNSW `vector_cosine_ops` trên hai cột embedding **nếu N ≤ 2000** (nếu lớn hơn: không index hoặc `halfvec` — quét toàn bảng vẫn nhanh ở quy mô này).
- RLS: **chỉ đọc** cho `authenticated` khi người đó đọc được bài (`exists (select 1 from tracks t where t.id = track_id)` — RLS của `tracks` tự áp dụng); **không policy ghi** → chỉ service role (admin pipeline) ghi.
- RPC dùng chung (**`security invoker`**): 
  - `match_tracks(p_embedding vector, p_model text, p_limit int, p_exclude uuid[] default '{}') → (track_id, similarity)` — tìm theo vector hồ sơ (**contract cho plan 4**).
  - `similar_tracks(p_track uuid, p_limit int, p_exclude uuid[])` — bài gần bài cho trước (dùng vector đã lưu, không gọi AI).
  - `match_lyric_chunks(p_embedding, p_model, p_limit)` → `(track_id, idx, text, similarity)`.

### 5.2 Pipeline `src/use-cases/index-track-ai.ts`
`indexTrack(trackId, { force })` (service role, server-only):
1. Đọc bài + tên nghệ sĩ + lyric; tính `content_hash` (tên + nghệ sĩ + lyric); trùng hash và không `force` → bỏ qua.
2. **Gắn mood bằng `chatJson`**: input = tên, nghệ sĩ, lyric (đã `strip_lrc`, cắt ≤ 3000 ký tự); output JSON `{moods[], energy, valence, genres[], language, summary, themes[]}`; **validate** (`ai-tags-validate.ts`: ép mood vào từ vựng, kẹp 0..1, chuẩn hoá genre, `language` mã ISO) — rác → thử lại 1 lần → vẫn hỏng thì bỏ qua bước này (vẫn lập embedding). Bài không có lyric → gắn theo tên / nghệ sĩ và đánh dấu `source='llm'` + `summary` ghi rõ "từ tên bài". Prompt viết bằng tiếng Anh nhưng yêu cầu hiểu lyric theo ngôn ngữ gốc (tiếng Việt).
3. `source='admin'` (đã sửa tay) → **không ghi đè** `moods/energy/valence/genres`; vẫn cập nhật embedding.
4. **Hồ sơ bài** = `${title} — ${artist}\n${summary}\nMoods: …\nThemes: …\n${lyric đầu ≤ 1500 ký tự}` → 1 embedding. **Đoạn lyric:** `chunkLyrics()` (thuần: 4–6 dòng, gối 1 dòng, bỏ dòng rỗng / trùng, tối đa 60 đoạn) → embed theo lô.
5. Ghi trong một lượt: upsert `track_ai_tags`, `track_embeddings`; xoá `lyric_chunks` cũ rồi chèn mới (cùng `model`).
6. Lỗi AI → ghi log ngắn (không kèm lyric), trả `{ok:false, reason}`; **không bao giờ** làm hỏng việc lưu bài của admin.

### 5.3 Điểm kích hoạt
- Admin tạo / sửa bài (`admin/tracks/actions.ts`) gọi `after(() => indexTrack(id))` — **file này do plan 1 sửa `access`; thêm 1 dòng ở cùng lượt khi thực thi**, lỗi chỉ log.
- `POST /api/admin/ai/reindex` (admin): body `{trackId}` hoặc `{all:true}` (xử lý tuần tự, tối đa N bài mỗi lần, trả tiến độ).
- `scripts/backfill-ai.mjs` (`--dry-run` mặc định in danh sách bài sẽ xử lý; `--run` mới gọi AI + ghi DB): idempotent theo `content_hash`, tuần tự, **chỉ bài thật đang có trong DB, không tạo dữ liệu mẫu**.

### 5.4 UI admin
`src/components/admin-track-ai-tags.tsx` (client, tự chứa): hiện mood / genre / language / tóm tắt, **sửa được** (chip chọn từ vựng, thanh trượt energy / valence, lưu → `source='admin'`), nút **Re-index** + trạng thái. Mount vào `admin-track-modal.tsx` (1 dòng, cùng lượt sửa với plan 1). Action ghi tag của admin dùng `requireAdmin()` + service role.

## 6. Phần D — Search ngữ nghĩa (mọi user)
- `src/use-cases/semantic-search.ts` (server): kiểm `aiConfigured()`; lấy embedding từ cache hoặc `embed([q])` (q ≤ 200 ký tự) → song song `match_tracks` + `match_lyric_chunks` (+ `search_catalog` từ tầng 1) → **RRF** (`rrf.ts`, thuần: `k=60`, trọng số tên > lyric chính xác > vector đoạn > vector hồ sơ, dedupe theo bài) → trả `Hit[]` với `match = {kind:'semantic', text}` (đoạn lyric hoặc tóm tắt khớp nhất).
- Chỉ gọi ở **trang `/search` (Enter)**, qua `search()`; `/api/suggest` (gõ) **không** gọi AI.
- Rơi về tầng 1 (không lỗi) khi: chưa cấu hình AI · lỗi AI / timeout. **Không còn** nhánh Free / Premium và không có gợi ý nâng cấp ở phần search.
- Nhãn "AI match" trên kết quả ngữ nghĩa; không đổi thứ tự khi tầng 1 đã trùng tên / tiền tố (kết quả tên chính xác luôn đứng đầu).
- Ngưỡng độ giống tối thiểu để không trả kết quả rác (dùng tương đối: bỏ kết quả có similarity < hằng số `SEMANTIC_MIN`, chỉnh sau khi xem dữ liệu thật; **ghi lại ví dụ truy vấn thật khi kiểm tay**).

## 7. Bảo mật / rủi ro
- **Prompt injection:** lyric là văn bản không tin cậy đưa vào LLM; kết quả LLM chỉ được dùng **sau khi ép vào từ vựng / kiểu** → injection không thể ghi nội dung tuỳ ý vào DB.
- **Chi phí:** search **không có hạn mức / giới hạn tần suất** (Alex chốt), nên chi phí tăng theo số lượt tìm của mọi người dùng. Giảm thiểu: chỉ chạy khi Enter, cache embedding truy vấn 10 phút, cắt độ dài ≤ 200 ký tự. Một lượt tìm = **1 lệnh embedding một câu ngắn** (rất rẻ), nhưng nếu lượng user lớn thì cần theo dõi hoá đơn AI (K15: Sentry / dashboard chi phí). Lập chỉ mục bài (admin) vẫn tính phí riêng: backfill 10 bài ≈ 10 lần chat + vài chục embedding.
- **Chất lượng tiếng Việt** phụ thuộc model của Alex; script probe in vài ví dụ để Alex đánh giá; ngưỡng `SEMANTIC_MIN` chỉnh sau.
- **Mood sai** (suy từ chữ): admin sửa được; plan 4 coi mood là tín hiệu mềm.
- Lyric của bài (có thể có bản quyền) được gửi tới nhà cung cấp AI của Alex để nhúng / gắn tag — ghi chú trong Privacy / Terms (K15).
- `unaccent` / `pg_trgm` / `vector` phải bật được trên Supabase của Alex (gói free hỗ trợ) — kiểm bằng migration.

## 8. Kế hoạch test (tuân thủ `CLAUDE.md`)
**Thuần logic (thêm vào `UNIT`, chạy ngay, không gọi mạng):**
`test-ai-client` (mock `fetch`: URL / header, chia lô embed, thứ tự theo `index`, sai chiều, retry 429 / 5xx, không retry 4xx, timeout, `max_completion_tokens` fallback, chưa cấu hình) · `test-ai-json` (code fence, văn bản thừa, dấu phẩy cuối, mảng thay vì object) · `test-ai-tags-validate` (ép từ vựng, kẹp 0..1, genre trùng, language lạ, >3 mood) · `test-lyric-chunks` (bỏ timestamp, gối dòng, giới hạn 60, tiếng Việt, lyric rỗng) · `test-embed-text` · `test-fold-parity` (cùng bảng ca kiểm cho `fold()` TS và danh sách kỳ vọng của `fold_text` SQL: `Đặng`, `Vũ`, `Sơn Tùng`, ký tự tổ hợp NFD) · `test-rrf` · `test-search-rank` · `test-ai-quota-limits` (cho các tính năng khác) · `test-query-embed-cache` (hit / miss / hết hạn / khoá theo model) · `test-migration-dim` (migration `0012` chứa đúng `vector(${EMBED_DIM})`).

**DB thật (thêm vào `DB`; chỉ chạy sau khi Alex chạy `0011`, `0012`; foreground, có timeout; xong chạy `clean-test-data.mjs --fail-if-found` và báo kết quả):**
- `test-search-db`: nghệ sĩ + bài tạm tên tiếng Việt có `${tag}` + lyric tạm; kiểm: `son tung ${tag}` ra `Sơn Tùng ${tag}`, `dang`↔`Đặng`, trùng / tiền tố / chứa / gần đúng, **lỗi chính tả 1 ký tự**, query 1–2 ký tự không nổ, khớp lyric trả đúng `snippet`, **RLS** (bài Suno private của người khác không lọt kết quả), `lyrics_fold` cập nhật khi sửa lyric và `guard_track_update` vẫn chặn chủ bài Suno sửa cột khác; `consume_ai_quota` nguyên tử (gọi song song không vượt hạn mức) và reset theo ngày (dùng cho tính năng AI khác); user không ghi được `track_ai_tags` / `track_embeddings` / `lyric_chunks`; **vector giả (cố định, không gọi AI)** do service role chèn → `match_tracks`, `similar_tracks`, `match_lyric_chunks` trả đúng thứ tự, `exclude` hoạt động, chỉ so cùng `model`. Dọn trong `finally` (bài trước, nghệ sĩ sau).
- Test **không** gọi API AI; script probe + backfill mới gọi (mục 9).

**Kiểm tay (Alex):** gõ `son tung`, `vu`, một câu hát nhớ mang máng, "bài buồn nói về mưa" (cả tài khoản Free), gõ sai chính tả → xem "Did you mean".

## 9. Việc Alex phải làm (theo thứ tự)
1. Điền 4 biến `AI_*` vào `.env.local` (và Vercel Production sau): `AI_BASE_URL=https://api.openai.com/v1`, `AI_API_KEY=sk-…`, `AI_EMBED_MODEL` (đề xuất `text-embedding-3-small`), `AI_CHAT_MODEL` (model chat bạn muốn dùng để gắn mood).
2. Báo tôi khi đã điền → tôi chạy `ai-probe` 1 lần (gọi OpenAI 2 lần, không ghi DB) để xác nhận chiều 1536 + chất lượng JSON.
3. Chạy `0011_search_base.sql` (độc lập, dùng được ngay cho phần B), sau đó `0012_ai_tracks.sql`.
4. **Đã cho phép** chạy `backfill-ai.mjs --run` **một lần** (gọi AI + ghi tag / embedding của 10 bài thật; dữ liệu dẫn xuất, không phải dữ liệu mẫu). Tôi chạy `--dry-run` trước, in danh sách, rồi `--run` foreground và báo kết quả.
5. Kiểm tay như mục 8.

## 10. Thứ tự task & tiêu chí xong
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | `fold-parity`, `ai-json`, `ai-tags-validate`, `lyric-chunks`, `rrf`, `search-rank`, `embed-text` + test thuần | `pnpm test:unit` xanh |
| 2 | `0011_search_base.sql` (viết, **chưa chạy**) → Alex duyệt + chạy | SQL chạy không lỗi |
| 3 | Viết lại `findHits` qua `search_catalog` + "Did you mean" + UI snippet; `test-search-db` | tsc + eslint sạch; DB test PASS + dọn sạch |
| 4 | `ai.ts`, `ai-quota`, `ai-probe` + `test-ai-client` | test xanh; Alex chạy probe |
| 5 | `0012_ai_tracks.sql` (`vector(1536)`) → Alex chạy | SQL chạy không lỗi |
| 6 | `index-track-ai`, route reindex, `after()` hook, UI admin tags, `backfill-ai.mjs` (`--dry-run` trước) | test thuần xanh; backfill `--run` có báo cáo |
| 7 | Search ngữ nghĩa (mọi user) + cache embedding truy vấn + UI nhãn "AI match" | DB test vector giả PASS; Alex kiểm tay truy vấn thật |

## 11. Câu hỏi đã chốt (Alex, 2026-12-04)
1. Nhà cung cấp: **OpenAI** (OpenAI-compatible ⇒ `ai.ts` không cần chỉnh giao thức).
2. Search ngữ nghĩa mở cho **mọi user**, chỉ chạy khi **Enter**.
3. **Bỏ giới hạn tần suất**; chỉ giữ cache + cắt độ dài.
4. **Cho phép** chạy backfill một lần trên 10 bài thật sau khi chạy migration.
**Còn cần Alex:** tên 2 model cụ thể (mục 9.1).
