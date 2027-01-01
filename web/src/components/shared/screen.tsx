import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The usual page: a heading, room for actions, and one scrolling column. */
export function Screen({ title, lead, actions, children, width = "max-w-4xl" }: { title: string; lead?: ReactNode; actions?: ReactNode; children: ReactNode; width?: string }) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain">
      <div className={cn("mx-auto w-full px-4 pt-6 pb-16 sm:px-8 sm:pt-9", width)}>
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[28px] leading-tight sm:text-[32px]">{title}</h1>
            {lead && <p className="mt-1 max-w-[62ch] text-pretty text-muted-foreground">{lead}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn("inline-grid h-5 min-w-5 place-items-center rounded-md border bg-muted px-1 font-sans text-[11px] font-medium text-muted-foreground", className)}>{children}</kbd>;
}
