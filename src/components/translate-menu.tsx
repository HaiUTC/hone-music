"use client";

import { useCallback, useRef, useState } from "react";
import { Check, Translate } from "@phosphor-icons/react/dist/ssr";
import { useDismiss } from "@/hooks/use-dismiss";
import { useEntitlement } from "@/stores/entitlement-store";
import { useTranslate } from "@/stores/translate-store";
import { useUpgrade } from "@/stores/upgrade-store";
import { LANGS, langName } from "@/use-cases/translate-lyrics-input";

/** Nút "Translate" + danh sách ngôn ngữ (Premium). Free: nút có ổ khoá nhỏ, bấm → dialog nâng cấp. */
export default function TranslateMenu({ className = "" }: { className?: string }) {
  const lang = useTranslate((s) => s.lang);
  const set = useTranslate((s) => s.set);
  const locked = useEntitlement((s) => s.isPremium) === false;
  const upgrade = useUpgrade((s) => s.show);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);

  return (
    <div ref={box} className={`relative ${className}`}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label="Translate lyrics" title={locked ? "Premium only" : "Translate lyrics"}
        onClick={() => (locked ? upgrade("Lyrics translation is for Premium members.") : setOpen(!open))}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold hover:bg-white/10 ${lang ? "bg-white/10 text-brand" : "text-muted hover:text-white"} ${locked ? "opacity-60" : ""}`}>
        <Translate size={16} />{lang ? langName(lang) : "Translate"}
      </button>
      {open && (
        <div role="menu" className="absolute top-full right-0 z-30 mt-1 w-44 rounded-md bg-[#282828] p-1 text-white shadow-2xl shadow-black/60">
          <button role="menuitemradio" aria-checked={lang === null} onClick={() => { set(null); setOpen(false); }} className="flex w-full items-center justify-between rounded-sm px-3 py-2 text-left text-sm hover:bg-white/10">Off{lang === null && <Check size={14} weight="bold" className="text-brand" />}</button>
          {LANGS.map((l) => (
            <button key={l.code} role="menuitemradio" aria-checked={lang === l.code} onClick={() => { set(l.code); setOpen(false); }} className="flex w-full items-center justify-between rounded-sm px-3 py-2 text-left text-sm hover:bg-white/10">{l.name}{lang === l.code && <Check size={14} weight="bold" className="text-brand" />}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Dòng trạng thái dưới tiêu đề: đang dịch / lỗi + Try again. Không hiện gì khi bình thường. */
export function TranslateStatus({ loading, error, className = "" }: { loading: boolean; error: string | null; className?: string }) {
  const retry = useTranslate((s) => s.retry);
  if (!loading && !error) return null;
  return error ? (
    <p role="alert" className={`text-xs text-red-400 ${className}`}>{error} <button onClick={retry} className="font-bold underline">Try again</button></p>
  ) : (
    <p role="status" className={`animate-pulse text-xs text-muted ${className}`}>Translating…</p>
  );
}
