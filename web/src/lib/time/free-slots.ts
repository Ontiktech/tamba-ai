/**
 * Finds start times where something of a given length fits.
 * Booking links, focus suggestions and "find a time" all share this function.
 */
export interface Span {
  start: number;
  end: number;
}
const MIN = 60_000;

export function freeSlots(busy: Span[], window: Span, needMin: number, bufferMin = 0, stepMin = 15): number[] {
  const need = needMin * MIN;
  const buffer = bufferMin * MIN;
  const step = stepMin * MIN;
  const blocks = busy
    .filter((b) => b.start - buffer < window.end && b.end + buffer > window.start)
    .map((b) => ({ start: Math.max(b.start - buffer, window.start), end: Math.min(b.end + buffer, window.end) }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const slots: number[] = [];
  let cursor = window.start;
  for (const b of [...blocks, { start: window.end, end: window.end }]) {
    while (cursor + need <= b.start) {
      slots.push(cursor);
      cursor += step;
    }
    if (b.end > cursor) {
      const gap = (b.end - window.start) % step;
      cursor = gap ? b.end + (step - gap) : b.end;
    }
  }
  return slots;
}

/** Uninterrupted free stretches of at least `minMin` minutes. */
export function freeGaps(busy: Span[], window: Span, minMin: number): Span[] {
  const sorted = busy.filter((b) => b.start < window.end && b.end > window.start).sort((a, b) => a.start - b.start);
  const gaps: Span[] = [];
  let cursor = window.start;
  for (const b of sorted) {
    if (b.start - cursor >= minMin * MIN) gaps.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (window.end - cursor >= minMin * MIN) gaps.push({ start: cursor, end: window.end });
  return gaps;
}
