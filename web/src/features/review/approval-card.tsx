"use client";

import Link from "next/link";
import type { Approval } from "@/contracts";
import { BrandLogo } from "@/components/brand-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { useApprovals, useDecide } from "@/lib/api/hooks";
import { timeLeft } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ApprovalOutcome, ApprovalPreview, DECLINE, VERB } from "./approval-parts";

/**
 * A short form of a request, for Home and chat. Words that would leave under
 * the person's name are never approved from here: those open in full first.
 */
export function ApprovalCard({ approval: a, className }: { approval: Approval; className?: string }) {
  const decide = useDecide();
  const mustRead = a.args.kind === "email" || a.args.kind === "post";
  const href = `/review?id=${a.id}`;
  return (
    <article className={cn("rounded-2xl border bg-card p-4", className)}>
      <div className="flex items-start gap-3">
        <BrandLogo provider={a.provider} />
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-[15px] leading-snug font-semibold"><Link href={href} className="hover:underline">{a.title}</Link></h3>
          <p className="mt-0.5 text-sm text-pretty text-muted-foreground">{a.reason}</p>
        </div>
      </div>
      <div className="mt-3.5"><ApprovalPreview args={a.args} short /></div>
      {a.state === "waiting" ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {mustRead ? (
            <Link href={href} className={buttonVariants({ size: "sm" })}>Read and decide</Link>
          ) : (
            <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: "approve", args_hash: a.args_hash })}>{VERB[a.args.kind]}</Button>
          )}
          <Button size="sm" variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: "decline", args_hash: a.args_hash })}>{DECLINE[a.args.kind]}</Button>
          <span className="tnum ml-auto text-xs text-muted-foreground">Expires {timeLeft(a.expires_at)}</span>
        </div>
      ) : (
        <ApprovalOutcome approval={a} className="mt-3 border-t pt-3" />
      )}
    </article>
  );
}

export function ApprovalById({ id }: { id: string }) {
  const { data } = useApprovals();
  const a = data?.find((x) => x.id === id);
  return a ? <ApprovalCard approval={a} /> : null;
}

export const useWaiting = () => useApprovals().data?.filter((a) => a.state === "waiting") ?? [];
