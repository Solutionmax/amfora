import { Skeleton } from "@/components/ui/skeleton";

function Rows({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="flex h-[58px] items-center gap-3.5 border-t border-line">
          <Skeleton className="size-[17px] rounded-[5px]" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-2.5 w-32" />
          </div>
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </>
  );
}

/** Today on the left and the storage column on the right, while the dashboard loads. */
export function DashboardSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]" aria-busy="true">
      <div>
        <Skeleton className="mb-3 h-4 w-20" />
        <Rows count={4} />
      </div>
      <div className="lg:border-l lg:border-line lg:pl-9">
        <Skeleton className="mb-3 h-4 w-20" />
        <Skeleton className="h-8 w-36" />
        <Skeleton className="mt-4 h-2 w-full rounded-full" />
        <Rows count={3} />
      </div>
    </div>
  );
}
