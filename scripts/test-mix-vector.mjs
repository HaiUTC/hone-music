// Vector trung bình có trọng số + cosine. Chạy: node scripts/test-mix-vector.mjs (Node >= 22.18)
import "./lib/ts-alias.mjs";
const { normalize, cosine, mixVectors, NEGATIVE_CAP } = await import("../src/use-cases/recommend/mix-vector.ts");

let fails = 0;
const check = (n, ok, x = "") => (ok || fails++, console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + x}`));
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const len = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));

check("normalize: độ dài 1", near(len(normalize([3, 4])), 1) && near(normalize([3, 4])[0], 0.6));
check("normalize: toàn 0 / rỗng / NaN → null", normalize([0, 0]) === null && normalize([]) === null && normalize([1, NaN]) === null);
check("cosine: cùng hướng 1, vuông góc 0, ngược -1", near(cosine([1, 0], [2, 0]), 1) && near(cosine([1, 0], [0, 5]), 0) && near(cosine([1, 0], [-3, 0]), -1));
check("cosine: khác chiều / toàn 0 / hỏng → 0, không ném lỗi", cosine([1, 0], [1, 0, 0]) === 0 && cosine([0, 0], [1, 1]) === 0 && cosine([NaN], [1]) === 0);

check("không có mục nào → null", mixVectors([]) === null);
check("một vector → chính nó đã chuẩn hoá", (() => { const r = mixVectors([{ vec: [0, 2], w: 1 }]); return near(r[0], 0) && near(r[1], 1); })());
check("trọng số bằng nhau → nằm giữa hai vector", (() => { const r = mixVectors([{ vec: [1, 0], w: 1 }, { vec: [0, 1], w: 1 }]); return near(r[0], Math.SQRT1_2) && near(r[1], Math.SQRT1_2); })());
check("trọng số lớn kéo kết quả về phía mình", (() => { const r = mixVectors([{ vec: [1, 0], w: 3 }, { vec: [0, 1], w: 1 }]); return r[0] > r[1]; })());
check("kết quả luôn có độ dài 1", near(len(mixVectors([{ vec: [1, 2, 3], w: 0.4 }, { vec: [-2, 0, 1], w: 2 }])), 1));
check("trọng số âm kéo kết quả ra xa vector bị bỏ qua", (() => {
  const base = mixVectors([{ vec: [1, 1], w: 1 }]);
  const withNeg = mixVectors([{ vec: [1, 1], w: 1 }, { vec: [1, 0], w: -0.3 }]);
  return cosine(withNeg, [1, 0]) < cosine(base, [1, 0]);
})());
check("trọng số âm cực lớn không đảo hướng gu (vẫn dương với phần cộng)", (() => {
  const r = mixVectors([{ vec: [1, 0], w: 1 }, { vec: [0, 1], w: -1000 }]);
  return cosine(r, [1, 0]) > 0 && near(len(r), 1) && r[1] < 0;
})());
check("phần trừ bị kẹp: bài bị bỏ qua cùng hướng với gu → vẫn ra hướng đó, không null", (() => { const r = mixVectors([{ vec: [1, 0], w: 1 }, { vec: [1, 0], w: -1000 }]); return r !== null && near(cosine(r, [1, 0]), 1); })());
check("chỉ có trọng số âm → null (không đủ tín hiệu)", mixVectors([{ vec: [1, 0], w: -1 }]) === null);
check("bỏ qua mục: trọng số 0, NaN, vector toàn 0, vector hỏng", (() => {
  const r = mixVectors([{ vec: [1, 0], w: 1 }, { vec: [0, 1], w: 0 }, { vec: [0, 1], w: NaN }, { vec: [0, 0], w: 5 }, { vec: [NaN, 1], w: 5 }]);
  return near(r[0], 1) && near(r[1], 0);
})());
check("vector khác chiều với vector hợp lệ đầu tiên bị bỏ (không ném lỗi)", (() => { const r = mixVectors([{ vec: [1, 0], w: 1 }, { vec: [0, 1, 0], w: 9 }]); return r.length === 2 && near(r[0], 1); })());
check("không sửa đầu vào", (() => { const v = [3, 4]; mixVectors([{ vec: v, w: 1 }]); return v[0] === 3 && v[1] === 4; })());
check("NEGATIVE_CAP nằm trong (0, 1)", NEGATIVE_CAP > 0 && NEGATIVE_CAP < 1);
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
