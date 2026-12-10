import { cn } from '@/lib/utils'

/** Small pulsing red dot used beside anything that is live right now. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn('relative flex h-2 w-2', className)} aria-hidden="true">
      <span className="absolute inline-flex h-full w-full rounded-full bg-destructive opacity-60 animate-ping motion-reduce:hidden" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" />
    </span>
  )
}
