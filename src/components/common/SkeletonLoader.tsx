export function MetricSkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, item) => (
        <div
          key={item}
          className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4 animate-pulse"
        >
          <div className="h-3 w-24 bg-[#E5E7EB] rounded mb-3" />
          <div className="h-6 w-20 bg-[#E5E7EB] rounded mb-2" />
          <div className="h-3 w-28 bg-[#F3F4F6] rounded" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden animate-pulse">
      <div className="h-10 bg-[#F7F8FA] border-b border-[#E5E7EB] px-4 flex items-center gap-4">
        <div className="h-3 w-24 bg-[#E5E7EB] rounded" />
        <div className="h-3 w-20 bg-[#E5E7EB] rounded" />
        <div className="h-3 w-28 bg-[#E5E7EB] rounded" />
        <div className="h-3 w-16 bg-[#E5E7EB] rounded ml-auto" />
      </div>
      <div className="divide-y divide-[#E5E7EB]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-11 px-4 flex items-center gap-4">
            <div className="h-3 w-28 bg-[#E5E7EB] rounded" />
            <div className="h-3 w-20 bg-[#F3F4F6] rounded" />
            <div className="h-3 w-24 bg-[#F3F4F6] rounded" />
            <div className="h-3 w-16 bg-[#F3F4F6] rounded ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}
