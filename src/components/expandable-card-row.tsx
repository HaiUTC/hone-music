"use client";

import { useState } from "react";
import CardRow, { type CardItem } from "@/components/card-row";

/** Hàng card có nút "Show all" / "Show less" (mặc định chỉ hiện vừa một hàng). */
export default function ExpandableCardRow({ title, items }: { title: string; items: CardItem[] }) {
  const [all, setAll] = useState(false);
  return (
    <CardRow
      title={title}
      items={items}
      wrap={all}
      action={items.length > 4 ? <button onClick={() => setAll(!all)} className="px-2 text-sm font-bold text-muted hover:text-white hover:underline">{all ? "Show less" : "Show all"}</button> : undefined}
    />
  );
}
