/** Khối chờ (skeleton) dùng làm fallback của <Suspense>: đúng bố cục trang thật để không nhảy layout khi dữ liệu về. */
const pulse = "animate-pulse bg-white/10";

export const Bar = ({ className = "" }: { className?: string }) => <div className={`${pulse} rounded ${className}`} />;

function Wrap({ label = "Loading", className = "", children }: { label?: string; className?: string; children: React.ReactNode }) {
  return <div role="status" aria-busy="true" aria-label={label} data-skeleton="" className={className}>{children}</div>;
}

export function TrackRowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="px-6">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-14 items-center gap-4">
          <Bar className="h-3 w-5" />
          <Bar className="size-10 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2"><Bar className="h-3.5 w-1/3" /><Bar className="h-3 w-1/5" /></div>
          <Bar className="h-3 w-10" />
        </div>
      ))}
    </div>
  );
}

/** Trang có đầu trang lớn (playlist / nghệ sĩ / user / liked): ảnh 232px + tiêu đề + nút play + danh sách bài. */
export function PageSkeleton({ round }: { round?: boolean }) {
  return (
    <Wrap>
      <div className="flex items-end gap-6 bg-gradient-to-b from-[#4a4a4a]/60 to-transparent p-6 pt-16">
        <div className={`${pulse} size-[232px] shrink-0 ${round ? "rounded-full" : "rounded"}`} />
        <div className="min-w-0 flex-1 space-y-4"><Bar className="h-4 w-24" /><Bar className="h-16 w-2/3 max-w-xl" /><Bar className="h-4 w-48" /></div>
      </div>
      <div className="px-6 py-4"><div className={`${pulse} size-14 rounded-full`} /></div>
      <TrackRowsSkeleton />
    </Wrap>
  );
}

export function CardRowSkeleton({ round, cards = 6 }: { round?: boolean; cards?: number }) {
  return (
    <section className="mt-8">
      <Bar className="mb-3 ml-2 h-7 w-56" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] auto-rows-[0] grid-rows-1 overflow-hidden">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="p-3">
            <div className={`${pulse} aspect-square w-full ${round ? "rounded-full" : "rounded-md"}`} />
            <Bar className="mt-3 h-4 w-3/4" /><Bar className="mt-2 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function HomeSkeleton() {
  return (
    <Wrap>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className={`${pulse} h-12 rounded`} />)}</div>
      <CardRowSkeleton /><CardRowSkeleton round />
    </Wrap>
  );
}

export function GuestHomeSkeleton() {
  return <Wrap><CardRowSkeleton /><CardRowSkeleton round /><CardRowSkeleton /></Wrap>;
}

export function ListSkeleton({ rows = 8 }: { rows?: number }) {
  return <Wrap className="py-4"><TrackRowsSkeleton rows={rows} /></Wrap>;
}

/** Cột "Your Library" bên trái. */
export function LibrarySkeleton() {
  return (
    <Wrap className="flex-1 space-y-1 px-2 pb-2">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-2">
          <div className={`${pulse} size-12 shrink-0 rounded`} />
          <div className="flex-1 space-y-2"><Bar className="h-3.5 w-2/3" /><Bar className="h-3 w-1/3" /></div>
        </div>
      ))}
    </Wrap>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Wrap className="max-w-4xl space-y-3">
      <Bar className="h-4 w-20" />
      {Array.from({ length: rows }, (_, i) => <Bar key={i} className="h-10 w-full" />)}
    </Wrap>
  );
}

export function InviteSkeleton() {
  return (
    <Wrap className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4 rounded-lg bg-elevated p-8">
        <div className={`${pulse} mx-auto size-40 rounded`} /><Bar className="mx-auto h-4 w-2/3" /><Bar className="mx-auto h-8 w-1/2" /><div className={`${pulse} mt-6 h-12 rounded-full`} />
      </div>
    </Wrap>
  );
}
