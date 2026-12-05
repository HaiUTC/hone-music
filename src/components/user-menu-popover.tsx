"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { useDismiss } from "@/hooks/use-dismiss";

/** Nút avatar + popover của menu tài khoản: đóng khi bấm ra ngoài, nhấn Esc, hoặc chọn một mục. Nội dung menu là Server Component truyền vào. */
export default function UserMenuPopover({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  return (
    <div ref={box} className="relative">
      <button aria-label="Account menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex size-12 cursor-pointer items-center justify-center rounded-full bg-elevated hover:scale-105">{trigger}</button>
      {/* chỉ ẩn bằng CSS (không gỡ khỏi DOM) để form Log out vẫn gửi được khi menu đóng lại ngay lúc bấm */}
      <div role="menu" hidden={!open} onClick={close} className="absolute right-0 z-20 mt-2 w-56 rounded-md bg-hover p-1 text-sm shadow-xl">{children}</div>
    </div>
  );
}
