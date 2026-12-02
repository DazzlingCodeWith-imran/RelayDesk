import { cn } from '../../utilities/format.ts';

export function LoadingSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-slate-200/70', className)}
    />
  );
}

export function TableRowSkeleton({ cols = 5 }: { cols?: number }) {
  return (
    <tr className="border-b border-slate-100">
      {Array.from({ length: cols }).map((_, idx) => (
        <td key={idx} className="px-4 py-3.5">
          <LoadingSkeleton className="h-4 w-full max-w-[140px]" />
        </td>
      ))}
    </tr>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <LoadingSkeleton className="h-3.5 w-24" />
      <LoadingSkeleton className="mt-3 h-8 w-16" />
      <LoadingSkeleton className="mt-2 h-3 w-32" />
    </div>
  );
}
