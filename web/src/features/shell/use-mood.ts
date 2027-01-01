"use client";

import type { TambaMood } from "@/components/mascot/tamba";
import { useAccount } from "@/lib/api/hooks";
import { useUi } from "@/lib/ui-store";
import { zoned } from "@/lib/time";
import { useNow } from "./providers";

/** Tamba's face follows what is really going on. */
export function useMood(): TambaMood {
  const now = useNow(60_000);
  const { data } = useAccount();
  const runs = useUi((s) => s.runs);
  const happy = useUi((s) => s.happyUntil > 0);
  const typing = useUi((s) => s.typing);
  const states = Object.values(runs);
  if (happy) return "happy";
  if (states.includes("talking")) return "talking";
  if (states.includes("thinking")) return "thinking";
  if (typing) return "listening";
  const hour = data ? zoned(now, data.time_zone).getHours() : 12;
  return hour >= 23 || hour < 6 ? "asleep" : "idle";
}
export const useAnimate = () => useAccount().data?.animate_assistant ?? true;
