"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowBendUpLeftIcon, ArrowDownIcon, CopyIcon, HeartIcon, ImageSquareIcon, MicrophoneIcon, PaperPlaneRightIcon, XIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Message } from "@/contracts";
import { Tamba } from "@/components/mascot/tamba";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMessages, usePatchTrack, usePrefs, useReact, useSendMessage, useTrack } from "@/lib/api/hooks";
import { capitalise, dayKey, formatTime, relativeDay } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { Part } from "./parts";

const plain = (m: Message) => m.parts.map((p) => (p.type === "text" ? p.text : p.type === "image" ? "Picture" : p.type === "question" ? p.question : "")).filter(Boolean).join("\n").replace(/\*\*/g, "");

interface Props {
  trackId?: string | null;
  eventId?: string | null;
  /** First things to try, shown when there are no messages. */
  starters?: string[];
  placeholder?: string;
  emptyTitle?: string;
  autoFocus?: boolean;
  className?: string;
}

export function Conversation({ trackId = null, eventId = null, starters = [], placeholder = "Ask Tamba…", emptyTitle = "What’s on your mind?", autoFocus, className }: Props) {
  const { data, isPending, error, refetch } = useMessages(trackId, eventId);
  const sendMessage = useSendMessage();
  const prefs = usePrefs();
  const run = useUi((s) => s.runs[trackId ?? eventId ?? "main"]) ?? "idle";
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);

  const send = useCallback(
    (text: string, answers?: string, image?: { url: string; name: string } | null) => {
      stick.current = true;
      sendMessage.mutate({ text, track_id: trackId, event_id: eventId, answers: answers ?? null, image: image ?? null, reply_to: replyTo?.id ?? null });
      setReplyTo(null);
    },
    [sendMessage, trackId, eventId, replyTo],
  );

  const toEnd = useCallback((behavior: ScrollBehavior = "auto") => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior }), []);
  useLayoutEffect(() => {
    if (stick.current) toEnd();
  }, [data, run, toEnd]);
  // Cards inside messages load after the text, so follow their growth too
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!inner.current) return;
    const o = new ResizeObserver(() => stick.current && toEnd());
    o.observe(inner.current);
    return () => o.disconnect();
  }, [toEnd, isPending]);

  // Say finished replies to screen readers once, not word by word
  const last = data?.at(-1);
  const [spoken, setSpoken] = useState("");
  const wasStreaming = useRef(false);
  useEffect(() => {
    if (last?.author !== "assistant") return;
    if (wasStreaming.current && !last.streaming) setSpoken(plain(last));
    wasStreaming.current = last.streaming;
  }, [last]);

  const thinking = run === "thinking" && (last?.author === "user" || !last?.streaming);
  const suggestions = last?.author === "assistant" && !last.streaming ? last.parts.flatMap((p) => (p.type === "suggestions" ? p.items : [])) : [];

  return (
    <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4"
        onScroll={(e) => {
          const el = e.currentTarget;
          const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          stick.current = near;
          setAway(!near);
        }}
      >
        <div ref={inner} className="mx-auto flex min-h-full max-w-[680px] flex-col justify-end py-5">
          {isPending ? (
            <div className="space-y-4" aria-busy aria-label="Loading messages">
              <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-3/5" />
            </div>
          ) : error ? (
            <ErrorState error={error} retry={() => void refetch()} />
          ) : !data.length ? (
            <div className="my-auto">
              <EmptyState mood="listening" title={emptyTitle} className="py-6" />
              {starters.length > 0 && <Chips items={starters} onPick={send} className="justify-center" />}
            </div>
          ) : (
            data.map((m, i) => {
              const prev = data[i - 1];
              const newDay = !prev || dayKey(prev.created_at, prefs.time_zone) !== dayKey(m.created_at, prefs.time_zone);
              return (
                <Fragment key={m.id}>
                  {newDay && <p className="my-4 text-center text-xs text-muted-foreground">{capitalise(relativeDay(m.created_at, prefs.time_zone))}</p>}
                  <Bubble m={m} first={newDay || prev?.author !== m.author} quoted={m.reply_to ? data.find((x) => x.id === m.reply_to) : undefined} send={send} onReply={() => setReplyTo(m)} />
                </Fragment>
              );
            })
          )}
          {thinking && (
            <div className="mt-4 flex items-center gap-3 text-sm text-muted-foreground">
              <Tamba variant="head" mood="thinking" className="w-9" /> Thinking…
            </div>
          )}
          {suggestions.length > 0 && run === "idle" && <Chips items={suggestions} onPick={send} className="mt-4 pl-12" />}
        </div>
      </div>
      {away && (
        <Button size="icon-sm" variant="outline" aria-label="Go to the newest message" className="absolute bottom-24 left-1/2 -translate-x-1/2 shadow-float" onClick={() => toEnd("smooth")}><ArrowDownIcon /></Button>
      )}
      <p className="sr-only" aria-live="polite">{spoken}</p>
      <Composer main={!trackId && !eventId} placeholder={placeholder} autoFocus={autoFocus} replyTo={replyTo} clearReply={() => setReplyTo(null)} onSend={send} />
    </div>
  );
}

/** A conversation inside a track also clears the track's unread count. */
export function TrackConversation({ trackId, ...rest }: Props & { trackId: string }) {
  const { data: track } = useTrack(trackId);
  const { mutate } = usePatchTrack();
  const unread = track?.unread ?? 0;
  useEffect(() => {
    if (unread > 0) mutate({ id: trackId, patch: { unread: 0 } });
  }, [unread, trackId, mutate]);
  return <Conversation trackId={trackId} {...rest} />;
}

const Chips = ({ items, onPick, className }: { items: string[]; onPick: (t: string) => void; className?: string }) => (
  <div className={cn("flex flex-wrap gap-2", className)}>
    {items.map((s) => <Button key={s} size="sm" variant="outline" className="h-auto min-h-8 py-1.5 text-left whitespace-normal" onClick={() => onPick(s)}>{s}</Button>)}
  </div>
);

function Bubble({ m, first, quoted, send, onReply }: { m: Message; first: boolean; quoted?: Message; send: (t: string, answers?: string) => void; onReply: () => void }) {
  const react = useReact();
  const prefs = usePrefs();
  const mine = m.author === "user";
  return (
    <div className={cn("group/msg relative flex gap-3", first ? "mt-5 first:mt-0" : "mt-2", mine && "justify-end")}>
      {!mine && <div className="w-9 shrink-0">{first && <Tamba variant="head" still={!m.streaming} mood={m.streaming ? "talking" : "idle"} className="w-9" />}</div>}
      <div className={cn("min-w-0", mine ? "max-w-[82%]" : "flex-1 pt-1.5")}>
        <span className="sr-only">{mine ? "You" : "Tamba"} at {formatTime(m.created_at, prefs)}:</span>
        {quoted && <p className="mb-1 line-clamp-1 text-xs text-muted-foreground">Replying to “{plain(quoted)}”</p>}
        <div className={cn("space-y-2.5", mine && "rounded-2xl rounded-br-md bg-berry-wash px-3.5 py-2 text-berry-ink")}>
          {m.parts.map((p, i) => <Part key={i} part={p} message={m} send={send} />)}
        </div>
        <div className={cn("flex h-7 items-center gap-0.5 text-muted-foreground", mine && "justify-end")}>
          {m.reaction && <button type="button" aria-label="Remove heart" onClick={() => react.mutate({ id: m.id, reaction: null })} className="-ml-1 grid size-7 place-items-center"><HeartIcon weight="fill" className="size-4 text-primary" /></button>}
          {!m.streaming && (
            <div className="flex items-center opacity-0 transition-opacity group-focus-within/msg:opacity-100 group-hover/msg:opacity-100 pointer-coarse:opacity-100">
              {!mine && !m.reaction && <Button size="icon-xs" variant="ghost" aria-label="Add a heart" onClick={() => react.mutate({ id: m.id, reaction: "heart" })}><HeartIcon /></Button>}
              <Button size="icon-xs" variant="ghost" aria-label="Copy message" onClick={() => void navigator.clipboard.writeText(plain(m)).then(() => toast("Copied", { duration: 1500 }))}><CopyIcon /></Button>
              <Button size="icon-xs" variant="ghost" aria-label="Reply to this message" onClick={onReply}><ArrowBendUpLeftIcon /></Button>
              <span className="tnum px-1.5 text-xs">{formatTime(m.created_at, prefs)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Composer({ main, placeholder, autoFocus, replyTo, clearReply, onSend }: {
  main: boolean; placeholder: string; autoFocus?: boolean; replyTo: Message | null; clearReply: () => void;
  onSend: (text: string, answers?: string, image?: { url: string; name: string } | null) => void;
}) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ url: string; name: string } | null>(null);
  const [voice, setVoice] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const { draft, takeDraft, setTyping } = useUi();

  // Text sent from the ask bar arrives here and goes straight out
  useEffect(() => {
    if (!main || draft === null) return;
    const d = takeDraft();
    if (d) onSend(d);
  }, [main, draft, takeDraft, onSend]);
  useEffect(() => {
    if (replyTo) box.current?.focus();
  }, [replyTo]);
  useEffect(() => {
    if (!autoFocus || !matchMedia("(pointer: fine)").matches) return;
    box.current?.focus();
  }, [autoFocus]);
  useEffect(() => () => setTyping(false), [setTyping]);

  const attach = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return void toast.error("Only pictures can be added here.");
    if (f.size > 1_500_000) return void toast.error("That picture is too big for the demo.", { description: "Choose one under 1.5 MB." });
    const r = new FileReader();
    r.onload = () => setImage({ url: String(r.result), name: f.name });
    r.readAsDataURL(f);
  };
  const submit = () => {
    if (!text.trim() && !image) return;
    onSend(text.trim(), undefined, image);
    setText("");
    setImage(null);
    setTyping(false);
  };
  return (
    <form
      className="shrink-0 px-4 pt-1 pb-4"
      onSubmit={(e) => { e.preventDefault(); submit(); }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); attach(e.dataTransfer.files[0]); }}
    >
      <div className="mx-auto max-w-[680px] rounded-3xl border border-input bg-card p-1.5 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
        {replyTo && (
          <div className="mb-1 flex items-center gap-2 rounded-2xl bg-muted py-1 pr-1 pl-3 text-sm text-muted-foreground">
            <span className="line-clamp-1 flex-1">Replying to “{plain(replyTo)}”</span>
            <Button type="button" size="icon-xs" variant="ghost" aria-label="Cancel reply" onClick={clearReply}><XIcon /></Button>
          </div>
        )}
        {image && (
          <div className="relative mb-1 w-fit p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt={image.name} className="h-20 rounded-xl border" />
            <Button type="button" size="icon-xs" variant="outline" aria-label="Remove picture" className="absolute -top-1 -right-2" onClick={() => setImage(null)}><XIcon /></Button>
          </div>
        )}
        <div className="flex items-end gap-1">
          <input ref={file} type="file" accept="image/*" className="hidden" tabIndex={-1} aria-hidden onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} />
          <Button type="button" size="icon" variant="ghost" aria-label="Add a picture" onClick={() => file.current?.click()}><ImageSquareIcon className="size-5" /></Button>
          {voice ? (
            <div role="status" className="flex h-9 flex-1 items-center gap-2 px-1 text-muted-foreground">
              <span className="flex h-5 items-center gap-0.5" aria-hidden>{[0, 0.15, 0.3, 0.1, 0.25].map((d, i) => <span key={i} className="tamba-talk h-full w-1 rounded-full bg-primary" style={{ animationDelay: `${d}s` }} />)}</span>
              Listening. Voice is a preview in this demo.
            </div>
          ) : (
            <textarea
              ref={box} rows={1} name="message" aria-label="Message Tamba" placeholder={placeholder} value={text}
              className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent px-1 py-1.5 outline-none placeholder:text-muted-foreground pointer-coarse:min-h-11 pointer-coarse:py-2.5 pointer-coarse:text-base"
              onChange={(e) => { setText(e.target.value); setTyping(!!e.target.value); }}
              onPaste={(e) => { const f = e.clipboardData.files[0]; if (f) { e.preventDefault(); attach(f); } }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
            />
          )}
          {text.trim() || image ? (
            <Button type="submit" size="icon" aria-label="Send"><PaperPlaneRightIcon weight="fill" /></Button>
          ) : (
            <Button type="button" size="icon" variant="ghost" aria-label={voice ? "Stop listening" : "Speak instead"} aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? <XIcon /> : <MicrophoneIcon className="size-5" />}</Button>
          )}
        </div>
      </div>
    </form>
  );
}
