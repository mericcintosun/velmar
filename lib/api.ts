// Helpers for app/api route handlers: every response is an ApiResult<T>.
// Server-only (imports next/server); never import this from a client component.

import { NextResponse } from "next/server";
import type { ZodType, ZodTypeDef } from "zod";
import { adapterMode } from "@/lib/adapter";
import { HTTP_STATUS, toVelmarError } from "@/lib/errors";
import type { ApiResult, ErrorCode } from "@/lib/types";

export function apiOk<T>(data: T, status = 200): NextResponse<ApiResult<T>> {
  return NextResponse.json<ApiResult<T>>({ ok: true, mode: adapterMode(), data }, { status });
}

export function apiFail<T>(error: ErrorCode, hint: string, status: number = HTTP_STATUS[error]): NextResponse<ApiResult<T>> {
  return NextResponse.json<ApiResult<T>>({ ok: false, mode: adapterMode(), error, hint }, { status });
}

/** Anything thrown becomes { ok: false, error, hint }. Provider text and stacks never pass through. */
export function apiCaught<T>(e: unknown): NextResponse<ApiResult<T>> {
  const v = toVelmarError(e);
  return apiFail<T>(v.error, v.hint);
}

/** Reads a JSON object body; an empty body reads as {}. Invalid JSON is null. */
export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (!text.trim()) return {};
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Reads and validates a body. Returns the parsed value, or a ready 400 response. */
export async function parseBody<Out, In>(
  req: Request,
  schema: ZodType<Out, ZodTypeDef, In>
): Promise<{ ok: true; data: Out } | { ok: false; fail: string }> {
  const body = await readBody(req);
  if (body === null) return { ok: false, fail: "The body must be a JSON object." };
  const r = schema.safeParse(body);
  if (!r.success) {
    const first = r.error.issues[0];
    const where = first?.path.length ? `${first.path.join(".")}: ` : "";
    return { ok: false, fail: `${where}${first?.message ?? "invalid body"}` };
  }
  return { ok: true, data: r.data };
}
