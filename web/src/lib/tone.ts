import type { CSSProperties } from "react";
import { EventColor } from "@/contracts";

/** Sets --tone for the tone-* classes in globals.css. */
export const tone = (color: EventColor) => ({ "--tone": `var(--ev-${color})` }) as CSSProperties;

export const COLORS = EventColor.options;
