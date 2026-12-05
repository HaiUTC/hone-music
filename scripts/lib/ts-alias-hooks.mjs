// Hook resolve cho Node: cho test .mjs import thẳng file .ts trong src/ dù file đó dùng alias "@/..." hoặc import tương đối không đuôi.
// Vì sao: Node chỉ bỏ type, không biết alias của tsconfig; thêm đuôi .ts vào mọi import sẽ làm tsc báo lỗi.
// "server-only" (do Next tự alias lúc build) → module rỗng khi chạy test.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = new URL("../../src/", import.meta.url);

export async function resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  let target = null;
  if (specifier.startsWith("@/")) target = new URL(specifier.slice(2), SRC);
  else if (specifier.startsWith(".") && context.parentURL?.startsWith(SRC.href) && !/\.[a-z]+$/i.test(specifier)) target = new URL(specifier, context.parentURL);
  if (target) {
    for (const ext of [".ts", ".tsx", "/index.ts"]) {
      if (existsSync(fileURLToPath(target.href + ext))) return next(target.href + ext, context);
    }
  }
  return next(specifier, context);
}
