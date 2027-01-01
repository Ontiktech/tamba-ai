"use client";

import { memo, useId } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Tamba: an original character drawn for this product.
 * One drawing, three crops, seven moods. All parts are plain SVG shapes, so
 * the artwork can be edited here without any external file.
 */
export type TambaMood =
  | "idle"
  | "listening"
  | "thinking"
  | "talking"
  | "happy"
  | "alert"
  | "asleep";

const C = {
  hair: "var(--tamba-hair, #2d1813)",
  hairMid: "var(--tamba-hair-mid, #43251d)",
  curl: "var(--tamba-curl, #6f4232)",
  skin: "#b97a50",
  skinShade: "#9d623d",
  skinLight: "#cb8f63",
  ink: "#24110f",
  shirt: "#b3204f",
  shirtDark: "#8f1840",
  shirtLight: "#cc3c69",
  tee: "#fff2ea",
  teeShade: "#f0d9cf",
  trouser: "#55735d",
  trouserDark: "#435d4b",
  shoe: "#fff6f0",
  shoeSole: "#f6c63c",
  cheek: "#d8596f",
};

type Blob = [cx: number, cy: number, r: number, turn: number];

const BACK_CURLS: Blob[] = [
  [66, 138, 14, 20], [59, 120, 17, 200], [58, 97, 20, 40], [65, 73, 21, 150],
  [81, 53, 22, 320], [102, 40, 22, 80], [124, 36, 23, 210], [147, 42, 22, 20],
  [165, 57, 21, 140], [177, 77, 20, 260], [182, 100, 19, 330], [180, 122, 16, 60],
  [173, 138, 13, 180],
];

const FRONT_CURLS: Blob[] = [
  [76, 90, 12, 30], [84, 72, 16, 190], [101, 60, 18, 300], [121, 64, 15, 90],
  [139, 59, 18, 220], [156, 71, 16, 10], [164, 89, 12, 130],
];

function Curl({ blob: [cx, cy, r, turn], front }: { blob: Blob; front?: boolean }) {
  const s = r * 0.52;
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={front ? C.hairMid : C.hair} />
      <path
        d={`M${cx - s} ${cy + s * 0.3}a${s} ${s} 0 1 1 ${s * 1.3} ${s * 0.72}a${s * 0.5} ${s * 0.5} 0 0 1 -${s * 0.55} -${s * 0.6}`}
        transform={`rotate(${turn} ${cx} ${cy})`}
        fill="none"
        stroke={C.curl}
        strokeWidth={front ? 2.6 : 2.2}
        strokeLinecap="round"
        opacity={front ? 0.9 : 0.6}
      />
    </>
  );
}

const Hair = {
  Back: memo(function HairBack() {
    return (
      <g className="tamba-curls">
        <ellipse cx="120" cy="94" rx="60" ry="54" fill={C.hair} />
        {BACK_CURLS.map((b) => (
          <Curl key={`${b[0]}-${b[1]}`} blob={b} />
        ))}
      </g>
    );
  }),
  Front: memo(function HairFront() {
    return (
      <g className="tamba-curls">
        {FRONT_CURLS.map((b) => (
          <Curl key={`${b[0]}-${b[1]}`} blob={b} front />
        ))}
        {/* one loose curl on the forehead */}
        <path
          d="M118 78c8 2 12 9 8 15s-12 4-11-2c1-4 5-5 7-2"
          fill="none"
          stroke={C.hairMid}
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
    );
  }),
};

function Eyes({ mood }: { mood: TambaMood }) {
  const stroke = { fill: "none", stroke: C.ink, strokeWidth: 5, strokeLinecap: "round" as const };
  if (mood === "happy") {
    return (
      <g>
        <path d="M92 118q9 -12 18 0" {...stroke} />
        <path d="M130 118q9 -12 18 0" {...stroke} />
      </g>
    );
  }
  if (mood === "asleep") {
    return (
      <g>
        <path d="M92 114q9 8 18 0" {...stroke} strokeWidth={4} />
        <path d="M130 114q9 8 18 0" {...stroke} strokeWidth={4} />
      </g>
    );
  }
  const big = mood === "alert" ? 1.14 : 1;
  const look = mood === "thinking" ? { x: 4, y: -4 } : mood === "listening" ? { x: 3, y: 0 } : { x: 0, y: 0 };
  return (
    <g className="tamba-eyes">
      <motion.g animate={look} transition={{ type: "spring", stiffness: 200, damping: 18 }}>
        {[101, 139].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="115" rx={7.2 * big} ry={9 * big} fill={C.ink} />
            <circle cx={x + 2.6} cy="111.4" r="2.7" fill="#fff" />
            <circle cx={x - 2.4} cy="118.6" r="1.3" fill="#fff" opacity="0.7" />
          </g>
        ))}
      </motion.g>
    </g>
  );
}

const BROWS: Record<TambaMood, { l: number; r: number; lr: number; rr: number }> = {
  idle: { l: 0, r: 0, lr: 0, rr: 0 },
  listening: { l: -2, r: -4, lr: -3, rr: 4 },
  thinking: { l: 1, r: -6, lr: 7, rr: 6 },
  talking: { l: -2, r: -2, lr: -2, rr: 2 },
  happy: { l: -5, r: -5, lr: -5, rr: 5 },
  alert: { l: -8, r: -8, lr: -6, rr: 6 },
  asleep: { l: 3, r: 3, lr: -4, rr: 4 },
};

function Brows({ mood }: { mood: TambaMood }) {
  const b = BROWS[mood];
  const spring = { type: "spring" as const, stiffness: 220, damping: 16 };
  const common = { fill: "none", stroke: C.hair, strokeWidth: 6.4, strokeLinecap: "round" as const };
  return (
    <>
      <motion.path d="M91 99q9 -5 19 -1" {...common} initial={false} animate={{ y: b.l, rotate: b.lr }} transition={spring} />
      <motion.path d="M130 98q10 -4 19 1" {...common} initial={false} animate={{ y: b.r, rotate: b.rr }} transition={spring} />
    </>
  );
}

function Mouth({ mood, clip }: { mood: TambaMood; clip: string }) {
  const line = { fill: "none", stroke: C.ink, strokeWidth: 4, strokeLinecap: "round" as const };
  switch (mood) {
    case "happy":
      return (
        <g>
          <clipPath id={clip}><path d="M103 141h34c0 13 -7 20 -17 20s-17 -7 -17 -20z" /></clipPath>
          <path d="M103 141h34c0 13 -7 20 -17 20s-17 -7 -17 -20z" fill="#5a1220" />
          <g clipPath={`url(#${clip})`}>
            <rect x="103" y="140" width="34" height="5.5" fill="#fff" />
            <ellipse cx="120" cy="161" rx="11" ry="7" fill="#e5697f" />
          </g>
        </g>
      );
    case "talking":
      return (
        <g className="tamba-talk">
          <path d="M108 142h24c0 10 -5 15 -12 15s-12 -5 -12 -15z" fill="#5a1220" />
          <ellipse cx="120" cy="154" rx="6.5" ry="3" fill="#e5697f" />
        </g>
      );
    case "thinking":
      return <path d="M112 149q9 -5 15 -1" {...line} />;
    case "alert":
      return <ellipse cx="120" cy="149" rx="5.5" ry="6.5" fill="#5a1220" />;
    case "asleep":
      return <path d="M114 148q6 4 12 0" {...line} strokeWidth={3.4} />;
    case "listening":
      return <path d="M109 144q11 9 22 0" {...line} />;
    default:
      return <path d="M105 143q15 13 30 0" {...line} />;
  }
}

function Hand({ x, y, r = 12 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill={C.skin} />;
}

function Sleeve({ d }: { d: string }) {
  return <path d={d} fill="none" stroke={C.shirt} strokeWidth="29" strokeLinecap="round" strokeLinejoin="round" />;
}

/** Arms that sit in front of the body, chosen by mood. */
function FrontArm({ mood }: { mood: TambaMood }) {
  switch (mood) {
    case "happy":
      return (
        <g className="tamba-wave">
          <path d="M207 168l6 -22" stroke={C.skin} strokeWidth="17" strokeLinecap="round" />
          <g stroke={C.skin} strokeWidth="7.5" strokeLinecap="round">
            <path d="M206 142l-4 -14" /><path d="M213 139l0 -16" /><path d="M220 142l5 -13" /><path d="M204 150l-11 -4" />
          </g>
          <circle cx="213" cy="145" r="11.5" fill={C.skin} />
          <Sleeve d="M176 222q26 -8 30 -44" />
        </g>
      );
    case "thinking":
      return (
        <g>
          <Sleeve d="M176 222q14 44 -18 40q-14 -4 -16 -32" />
          <path d="M142 216q-4 -14 -6 -28" stroke={C.skin} strokeWidth="16" strokeLinecap="round" fill="none" />
          <path d="M134 184l-10 -9" stroke={C.skin} strokeWidth="8" strokeLinecap="round" />
          <Hand x={137} y={186} r={10.5} />
        </g>
      );
    case "listening":
      return (
        <g>
          <Sleeve d="M176 222q34 -4 24 -48" />
          <path d="M199 166q-3 -16 -12 -26" stroke={C.skin} strokeWidth="15" strokeLinecap="round" fill="none" />
          <Hand x={185} y={134} r={11.5} />
        </g>
      );
    case "talking":
      return (
        <g>
          <Sleeve d="M176 222q10 30 30 16" />
          <path d="M212 234l12 -12" stroke={C.skin} strokeWidth="15" strokeLinecap="round" />
          <Hand x={226} y={219} r={11.5} />
        </g>
      );
    case "alert":
      return (
        <g>
          <Sleeve d="M176 222q28 -4 28 -40" />
          <path d="M204 172v-14" stroke={C.skin} strokeWidth="16" strokeLinecap="round" />
          <path d="M204 152v-24" stroke={C.skin} strokeWidth="8.5" strokeLinecap="round" />
          <Hand x={204} y={152} r={12} />
        </g>
      );
    default:
      return (
        <g>
          <Hand x={184} y={318} />
          <Sleeve d="M176 222q16 40 8 82" />
        </g>
      );
  }
}

const HEAD_TILT: Record<TambaMood, number> = {
  idle: 0, listening: 5, thinking: -5, talking: 1, happy: -3, alert: 0, asleep: 0,
};

const VIEWBOX = {
  full: "12 4 226 440",
  bust: "18 4 222 240",
  head: "34 6 172 172",
} as const;

export interface TambaProps {
  mood?: TambaMood;
  variant?: keyof typeof VIEWBOX;
  className?: string;
  /** Turn off looping movement, for very small or repeated uses. */
  still?: boolean;
  /** Say who this is to screen readers. Leave out when decorative. */
  label?: string;
}

export function Tamba({ mood = "idle", variant = "bust", className, still, label }: TambaProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const headOnly = variant === "head";
  return (
    <svg
      viewBox={VIEWBOX[variant]}
      className={cn("tamba block h-auto w-full", variant === "full" && "overflow-visible", still && "tamba-still", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-mood={mood}
    >
      <g className={mood === "happy" && !headOnly ? "tamba-hop" : undefined}>
        {variant === "full" && (
          <g>
            <ellipse cx="120" cy="434" rx="66" ry="7" fill="#2c1520" opacity="0.1" />
            <path d="M88 318h64l2 92h-26l-7 -62 -8 62h-27z" fill={C.trouser} strokeLinejoin="round" stroke={C.trouser} strokeWidth="6" />
            <path d="M121 340l-8 68" stroke={C.trouserDark} strokeWidth="3" strokeLinecap="round" />
            {[0, 1].map((i) => (
              <g key={i} transform={i ? "translate(240 0) scale(-1 1)" : undefined}>
                <path d="M84 408h28v18h-44c0 -11 8 -13 16 -18z" fill={C.shoe} />
                <path d="M68 426h44" stroke={C.shoeSole} strokeWidth="6" strokeLinecap="round" />
                <path d="M88 412l7 5M95 409l7 5" stroke={C.shirt} strokeWidth="2.6" strokeLinecap="round" />
              </g>
            ))}
          </g>
        )}

        <g className="tamba-body">
          <Hair.Back />
          {!headOnly && (
            <g>
              {/* arm behind */}
              <Hand x={56} y={318} />
              <Sleeve d="M64 222q-16 40 -8 82" />
              {/* tee, then open overshirt */}
              <path d="M92 196q28 18 56 0l8 130h-72z" fill={C.tee} />
              <path d="M94 199q26 20 52 0" fill="none" stroke={C.teeShade} strokeWidth="5" strokeLinecap="round" />
              <path d="M96 192q-34 6 -44 24q-3 6 -2 14l12 98q14 5 38 3q2 -72 -4 -139z" fill={C.shirt} />
              <path d="M144 192q34 6 44 24q3 6 2 14l-12 98q-14 5 -38 3q-2 -72 4 -139z" fill={C.shirt} />
              <path d="M96 190l-9 9 9 24 11 -15z" fill={C.shirtLight} />
              <path d="M144 190l9 9 -9 24 -11 -15z" fill={C.shirtLight} />
              <path d="M68 258h22v14q-11 8 -22 0z" fill={C.shirtDark} opacity="0.75" />
              <circle cx="145" cy="246" r="2.8" fill={C.tee} /><circle cx="145" cy="274" r="2.8" fill={C.tee} /><circle cx="144" cy="302" r="2.8" fill={C.tee} />
            </g>
          )}
          <path d="M101 156h38v36q-19 16 -38 0z" fill={C.skinShade} />

          <g className={mood === "asleep" ? "tamba-doze" : undefined}>
            <motion.g
              initial={false}
              animate={{ rotate: HEAD_TILT[mood] }}
              transition={{ type: "spring", stiffness: 120, damping: 14 }}
              style={{ transformOrigin: "50% 92%" }}
            >
              <circle cx="75" cy="122" r="11" fill={C.skin} /><circle cx="165" cy="122" r="11" fill={C.skin} />
              <path d="M73 118q5 2 4 8M167 118q-5 2 -4 8" stroke={C.skinShade} strokeWidth="2.6" fill="none" strokeLinecap="round" />
              <path d="M74 104c0 -32 19 -45 46 -45s46 13 46 45c0 18 -2 33 -8 45c-7 14 -22 24 -38 24s-31 -10 -38 -24c-6 -12 -8 -27 -8 -45z" fill={C.skin} />
              <path d="M77 128c2 9 3 15 5 21c7 14 22 24 38 24s31 -10 38 -24c2 -6 3 -12 5 -21c-5 9 -12 11 -19 9c-7 -3 -16 -3 -24 -3s-17 0 -24 3c-7 2 -14 0 -19 -9z" fill={C.hair} opacity="0.13" />
              <ellipse cx="91" cy="136" rx="9" ry="5.6" fill={C.cheek} opacity="0.38" />
              <ellipse cx="149" cy="136" rx="9" ry="5.6" fill={C.cheek} opacity="0.38" />
              <path d="M119 121q-5 9 0 11q3 1 6 -1" fill="none" stroke={C.skinShade} strokeWidth="3.6" strokeLinecap="round" />
              <Eyes mood={mood} />
              <Brows mood={mood} />
              <Mouth mood={mood} clip={`m${id}`} />
              <Hair.Front />
            </motion.g>
          </g>

          {!headOnly && <FrontArm mood={mood} />}
        </g>

        {mood === "asleep" && !headOnly && (
          <g fill="none" stroke={C.trouser} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
            <path className="tamba-zed" d="M196 62h13l-13 15h13" />
            <path className="tamba-zed" style={{ animationDelay: "1.1s" }} d="M212 36h10l-10 12h10" />
          </g>
        )}
        {mood === "thinking" && !headOnly && (
          <g fill={C.shirt}>
            {[0, 1, 2].map((i) => (
              <circle key={i} className="tamba-dot" style={{ animationDelay: `${i * 0.16}s` }} cx={200 + i * 14} cy={60 - i * 5} r="5" />
            ))}
          </g>
        )}
        {mood === "alert" && !headOnly && (
          <g stroke="#f6c63c" strokeWidth="5.5" strokeLinecap="round">
            <path d="M186 116l-8 -8M204 110v-12M222 116l8 -8" />
          </g>
        )}
      </g>
    </svg>
  );
}
