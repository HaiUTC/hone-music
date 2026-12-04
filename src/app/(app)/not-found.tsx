import StatusView from "@/components/status-view";

/** notFound() trong các trang đã đăng nhập: vẫn nằm trong khung app (sidebar, player). */
export default function NotFound() {
  return <StatusView title="Couldn't find that page" text="The link may be broken, or the page may have been removed." />;
}
