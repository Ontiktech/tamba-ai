/** Streams one assistant message, part by part, the way a real agent would. */
import type { Message, MessagePart } from "@/contracts";
import { db, nowIso, uid } from "../db";

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Reply {
  readonly message: Message;
  private credits = 4;
  constructor(readonly track_id: string | null, readonly event_id: string | null) {
    this.message = {
      id: uid("msg"), track_id, event_id, reply_to: null, author: "assistant", parts: [],
      reaction: null, streaming: true, credits: 0, created_at: nowIso(),
    };
  }
  private state(state: "thinking" | "talking" | "idle") {
    db.emit({ type: "run", track_id: this.track_id, event_id: this.event_id, state });
  }
  private push() {
    db.write("messages", structuredClone(this.message), false);
    db.emit({ type: "message", message: structuredClone(this.message) });
  }
  async start() {
    this.state("thinking");
    await wait(450);
  }
  /** Show a piece of work while it happens. */
  async step(label: string, ms = 800) {
    this.state("thinking");
    const part: MessagePart = { type: "step", label, state: "running" };
    this.message.parts.push(part);
    this.push();
    await wait(ms);
    part.state = "done";
    this.credits += 7;
    this.push();
  }
  async text(text: string) {
    this.state("talking");
    const part = this.message.parts.push({ type: "text", text: "" }) - 1;
    this.push();
    const slot = this.message.parts[part] as { type: "text"; text: string };
    for (const word of text.match(/\S+\s*/g) ?? []) {
      slot.text += word;
      db.emit({ type: "delta", message_id: this.message.id, track_id: this.track_id, event_id: this.event_id, part, text: word });
      await wait(/[.!?]\s*$/.test(word) ? 90 : 24);
    }
    this.credits += Math.ceil(text.length / 40);
  }
  async part(part: MessagePart) {
    await wait(180);
    this.message.parts.push(part);
    this.push();
  }
  suggest(...items: string[]) {
    return this.part({ type: "suggestions", items });
  }
  finish(summary: string) {
    this.message.streaming = false;
    this.message.credits = this.credits;
    this.push();
    this.state("idle");
    db.act({ tool: "chat_reply", summary, actor: "assistant", credits: this.credits, track_id: this.track_id, undoable: false }, () => {});
  }
}
