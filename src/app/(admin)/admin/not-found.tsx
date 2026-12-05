import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
      <h2 className="text-2xl font-extrabold">Couldn’t find that</h2>
      <p className="max-w-sm text-muted">It may have been deleted, or the link is wrong.</p>
      <Link href="/admin/analytics" className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105">Back to Analytics</Link>
    </div>
  );
}
