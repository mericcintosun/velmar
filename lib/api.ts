// Helpers for app/api route handlers: every response is an ApiResult<T>.
// Server-only (imports next/server); never import this from a client component.

import { NextResponse } from "next/server";
import { adapterMode } from "@/lib/adapter";
import type { ApiResult } from "@/lib/types";

export function apiOk<T>(data: T, status = 200): NextResponse<ApiResult<T>> {
  return NextResponse.json<ApiResult<T>>({ ok: true, mode: adapterMode(), data }, { status });
}

export function apiFail<T>(code: string, message: string, status: number): NextResponse<ApiResult<T>> {
  return NextResponse.json<ApiResult<T>>({ ok: false, mode: adapterMode(), error: { code, message } }, { status });
}

/** A thrown adapter call (for example the real adapter before Phase 2) becomes ok: false with status 500. */
export function apiCaught<T>(e: unknown): NextResponse<ApiResult<T>> {
  return apiFail<T>("adapter_error", e instanceof Error ? e.message : "The adapter call failed.", 500);
}

/** Reads a JSON object body; an empty or invalid body reads as {}. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const text = await req.text();
    if (!text.trim()) return {};
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
