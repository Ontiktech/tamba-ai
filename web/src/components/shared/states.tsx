"use client";

import type { ReactNode } from "react";
import { Tamba, type TambaMood } from "@/components/mascot/tamba";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorText } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";

export function EmptyState({ mood = "idle", title, children, action, className }: { mood?: TambaMood; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto flex max-w-sm flex-col items-center px-6 py-12 text-center", className)}>
      <Tamba mood={mood} className="w-28" />
      <h2 className="mt-3 text-xl">{title}</h2>
      {children && <p className="mt-1.5 text-pretty text-muted-foreground">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry, className }: { error: unknown; retry?: () => void; className?: string }) {
  return (
    <div role="alert">
      <EmptyState mood="alert" title="That didn’t load" className={className} action={retry && <Button variant="outline" onClick={retry}>Try again</Button>}>
        {errorText(error)}
      </EmptyState>
    </div>
  );
}

export function RowsSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-busy aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4" style={{ width: `${62 - i * 7}%` }} />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
