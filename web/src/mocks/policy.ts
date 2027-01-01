/** Decides whether an action may run. Mirrors the policy in the specification. */
import type { Risk } from "@/contracts";

export interface Action {
  tool: string;
  risk: Risk;
  recipients?: string[];
  has_guests?: boolean;
}
export interface Grant {
  id: string;
  track_id: string;
  tool: string;
  recipients: string[];
  remaining: number;
  expires_at: string;
}

export type Verdict = "run" | "ask" | "block";

export function decide(action: Action, grants: Grant[], now: number, sources: string[] = []): Verdict {
  if (action.risk === "money") return "block"; // the person does the last step
  if (action.risk === "read") return "run";
  if (action.risk === "own" && !action.has_guests) return "run"; // reversible, inside our own data
  const to = action.recipients ?? [];
  for (const g of grants) {
    if (
      g.tool === action.tool &&
      g.remaining > 0 &&
      now < new Date(g.expires_at).getTime() &&
      to.length > 0 &&
      to.every((r) => g.recipients.includes(r)) &&
      sources.every((s) => g.recipients.includes(s)) // no third party had a say
    )
      return "run";
  }
  return "ask";
}

/** Small stable hash, enough to show the "what ran is what you approved" check. */
export function hashArgs(args: unknown): string {
  const sorted = JSON.stringify(args, (_, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
  let h = 0x811c9dc5;
  for (let i = 0; i < sorted.length; i++) h = Math.imul(h ^ sorted.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}
