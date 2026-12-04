"use client";

import { useEffect, useRef, useState } from "react";
import { CaretDown, Check, MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import Cover from "@/components/cover";
import { useDismiss } from "@/hooks/use-dismiss";
import { filterOptions } from "@/use-cases/filter-options";

/** image: URL ảnh tròn bên trái (null = chưa có ảnh → icon người); bỏ trống (undefined) ở mọi option = không hiện ảnh. */
type Option = { id: string; label: string; image?: string | null };
type Props = { options: Option[]; value: string; onChange: (id: string) => void; placeholder: string; ariaLabel: string; className?: string };

/** Ô chọn kiểu popover có tìm kiếm (thay <select>): gõ để lọc, ↑↓ + Enter hoặc bấm để chọn, Esc / bấm ra ngoài để đóng. */
export default function SearchSelect({ options, value, onChange, placeholder, ariaLabel, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const shown = filterOptions(options, query);
  const close = () => { setOpen(false); setQuery(""); };
  useDismiss(root, open, close);

  const choose = (id: string) => { onChange(id); close(); };
  const toggle = () => {
    if (open) return close();
    setActive(Math.max(0, options.findIndex((o) => o.id === value)));
    setOpen(true);
  };
  // giữ dòng đang chọn bằng bàn phím trong vùng nhìn thấy
  useEffect(() => { list.current?.children[active]?.scrollIntoView({ block: "nearest" }); }, [active, open]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); close(); } // chỉ đóng popover, không đóng modal chứa nó
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (shown[active]) choose(shown[active].id); }
  };

  const selected = options.find((o) => o.id === value);
  const withImages = options.some((o) => o.image !== undefined);
  const pic = (o: Option, size: string) => withImages && <Cover src={o.image} round person className={`${size} shrink-0`} />;
  return (
    <div ref={root} className={`relative ${className}`}>
      <button type="button" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onClick={toggle}
        className="flex w-full items-center justify-between gap-2 rounded bg-white/10 px-3 py-2.5 text-left text-sm outline-none focus-visible:ring-1 focus-visible:ring-white/40">
        <span className="flex min-w-0 items-center gap-2">
          {selected && pic(selected, "size-6")}
          <span className={`truncate ${selected ? "" : "text-muted"}`}>{selected?.label ?? placeholder}</span>
        </span>
        <CaretDown size={16} className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-md bg-hover shadow-xl shadow-black/50 ring-1 ring-white/10">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            <MagnifyingGlass size={16} className="shrink-0 text-muted" />
            <input autoFocus value={query} placeholder="Search" aria-label={`Search ${ariaLabel.toLowerCase()}`}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onKey}
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted" />
          </div>
          <ul ref={list} role="listbox" aria-label={ariaLabel} className="max-h-56 overflow-y-auto p-1">
            {shown.length === 0 && <li className="px-3 py-2 text-sm text-muted">No results</li>}
            {shown.map((o, i) => (
              <li key={o.id} role="option" aria-selected={o.id === value} onMouseEnter={() => setActive(i)} onClick={() => choose(o.id)}
                className={`flex cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm ${i === active ? "bg-white/10" : ""}`}>
                {pic(o, "size-8")}
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.id === value && <Check size={16} className="shrink-0 text-brand" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
