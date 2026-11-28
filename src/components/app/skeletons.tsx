import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton({ metrics = 4 }: { metrics?: number }) {
  return (
    <div className="space-y-6" aria-busy>
      <div className="space-y-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      {metrics ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: metrics }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-[14px]" />
          ))}
        </div>
      ) : null}
      <Skeleton className="h-80 rounded-[14px]" />
    </div>
  );
}
