import StatusView from "@/components/status-view";

/** Địa chỉ không tồn tại (không thuộc trang nào). */
export default function NotFound() {
  return <div className="h-dvh overflow-y-auto"><StatusView title="Couldn't find that page" text="The link may be broken, or the page may have been removed." /></div>;
}
