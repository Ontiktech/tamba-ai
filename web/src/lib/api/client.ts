/**
 * The only place in the app that talks to the network.
 * Point NEXT_PUBLIC_API_URL at a real backend and nothing else changes.
 */
import type { z } from "zod";
import { ApiErrorBody } from "@/contracts";

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly action: string | null;
  readonly current: unknown;
  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.action = body.action;
    this.current = body.current;
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface Options<S extends z.ZodType> {
  schema: S;
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Reuse the same key to retry safely. One is made for you otherwise. */
  idempotencyKey?: string;
}

async function request<S extends z.ZodType>(method: string, path: string, o: Options<S>): Promise<z.infer<S>> {
  const url = new URL(API_BASE + path, window.location.origin);
  for (const [k, v] of Object.entries(o.query ?? {})) {
    if (v !== null && v !== undefined) url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (o.body !== undefined) headers["Content-Type"] = "application/json";
  if (method === "POST") headers["Idempotency-Key"] = o.idempotencyKey ?? crypto.randomUUID();

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: "include",
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      signal: o.signal,
    });
  } catch (cause) {
    if (o.signal?.aborted) throw cause;
    throw new ApiError(0, {
      code: "offline",
      message: "Tamba can’t reach the server.",
      action: "Check your connection and try again.",
    });
  }

  const json: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  // Cancelled while the answer was still arriving: that is not a bad answer
  o.signal?.throwIfAborted();
  if (!res.ok) {
    const parsed = ApiErrorBody.safeParse(json);
    throw new ApiError(
      res.status,
      parsed.success
        ? parsed.data
        : { code: "unknown", message: "Something went wrong on the server.", action: "Try again in a moment." },
    );
  }
  const parsed = o.schema.safeParse(json);
  if (!parsed.success) {
    console.error(`${method} ${path} does not match the contract. ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "answer"}: ${i.message}`).join("; ")}`);
    throw new ApiError(res.status, {
      code: "contract",
      message: "The server sent something Tamba doesn’t understand.",
      action: "Reload the page. If it keeps happening, the app may need an update.",
    });
  }
  return parsed.data;
}

export const api = {
  get: <S extends z.ZodType>(path: string, o: Options<S>) => request("GET", path, o),
  post: <S extends z.ZodType>(path: string, o: Options<S>) => request("POST", path, o),
  patch: <S extends z.ZodType>(path: string, o: Options<S>) => request("PATCH", path, o),
  put: <S extends z.ZodType>(path: string, o: Options<S>) => request("PUT", path, o),
  delete: <S extends z.ZodType>(path: string, o: Options<S>) => request("DELETE", path, o),
};
