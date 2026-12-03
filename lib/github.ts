// Keyless GitHub REST reads, called from the browser (60 requests per hour per IP).
// This is the real path from the first commit: no mock behind it.

import type { ResolutionCheck, Room, Side } from "@/lib/types";

const API = "https://api.github.com";
const HEADERS = { Accept: "application/vnd.github+json" };

export interface MilestoneRef {
  owner: string;
  repo: string;
  number: number;
}

export function parseMilestoneUrl(input: string): MilestoneRef | null {
  const m = input.trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)\/milestone\/(\d+)/i);
  return m ? { owner: m[1], repo: m[2], number: Number(m[3]) } : null;
}

export const roomIdFor = (ref: MilestoneRef) => `${ref.owner}--${ref.repo}--${ref.number}`;

export function parseRoomId(id: string): MilestoneRef | null {
  const m = decodeURIComponent(id).match(/^([\w.-]+?)--([\w.-]+)--(\d+)$/);
  return m ? { owner: m[1], repo: m[2], number: Number(m[3]) } : null;
}

export const milestoneUrl = (ref: MilestoneRef) => `https://github.com/${ref.owner}/${ref.repo}/milestone/${ref.number}`;

export const milestoneUrlForRoom = (room: Pick<Room, "repo" | "milestoneNumber">) =>
  `https://github.com/${room.repo}/milestone/${room.milestoneNumber}`;

export class GithubError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface GhMilestone {
  title: string;
  state: "open" | "closed";
  due_on: string | null;
  created_at: string;
  closed_at: string | null;
  html_url: string;
}

interface GhIssue {
  number: number;
  title: string;
  state: "open" | "closed";
  closed_at: string | null;
  assignee: { login: string } | null;
  pull_request?: unknown;
}

export interface LiveMilestone {
  title: string;
  state: "open" | "closed";
  dueOn: string | null;
  createdAt: string;
  closedAt: string | null;
  htmlUrl: string;
  closures: { number: number; closedAt: string }[];
  openIssues: { number: number; title: string; assignee: string | null }[];
}

async function toError(res: Response): Promise<GithubError> {
  if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(res.headers.get("x-ratelimit-reset") ?? 0) * 1000;
    const when = reset ? new Date(reset).toISOString().slice(11, 16) + " UTC" : "the top of the hour";
    return new GithubError(`GitHub's keyless limit (60 requests an hour per IP) is used up. It resets at ${when}.`, res.status);
  }
  if (res.status === 404) return new GithubError("Milestone not found. Check the number and that the repository is public.", 404);
  return new GithubError(`GitHub answered ${res.status}. Try again in a minute.`, res.status);
}

async function getMilestoneMeta(ref: MilestoneRef, signal?: AbortSignal): Promise<GhMilestone> {
  const res = await fetch(`${API}/repos/${ref.owner}/${ref.repo}/milestones/${ref.number}`, { headers: HEADERS, signal });
  if (!res.ok) throw await toError(res);
  return (await res.json()) as GhMilestone;
}

/** Milestone plus every issue in it (pull requests filtered out). Two requests. */
export async function fetchMilestone(ref: MilestoneRef, signal?: AbortSignal): Promise<LiveMilestone> {
  const m = await getMilestoneMeta(ref, signal);
  const res = await fetch(`${API}/repos/${ref.owner}/${ref.repo}/issues?milestone=${ref.number}&state=all&per_page=100`, {
    headers: HEADERS,
    signal,
  });
  if (!res.ok) throw await toError(res);
  const issues = ((await res.json()) as GhIssue[]).filter((i) => !i.pull_request);
  return {
    title: m.title,
    state: m.state,
    dueOn: m.due_on,
    createdAt: m.created_at,
    closedAt: m.closed_at,
    htmlUrl: m.html_url,
    closures: issues
      .filter((i) => i.state === "closed" && i.closed_at)
      .map((i) => ({ number: i.number, closedAt: i.closed_at as string })),
    openIssues: issues
      .filter((i) => i.state === "open")
      .map((i) => ({ number: i.number, title: i.title, assignee: i.assignee?.login ?? null })),
  };
}

/** Resolution rule: YES if the milestone closed on or before due_on, NO once due_on passes without it. */
export function outcomeFor(state: "open" | "closed", closedAt: string | null, dueOn: string, nowMs: number): Side | null {
  const due = Date.parse(dueOn);
  if (state === "closed" && closedAt) return Date.parse(closedAt) <= due ? "YES" : "NO";
  return nowMs > due ? "NO" : null;
}

export function roomFromLive(ref: MilestoneRef, live: LiveMilestone, nowMs: number): Room {
  if (!live.dueOn) {
    throw new GithubError("This milestone has no due date. Set one on GitHub so the market has an end time.", 422);
  }
  const outcome = outcomeFor(live.state, live.closedAt, live.dueOn, nowMs);
  return {
    id: roomIdFor(ref),
    repo: `${ref.owner}/${ref.repo}`,
    milestoneNumber: ref.number,
    milestoneTitle: live.title,
    team: ref.owner,
    members: 1,
    createdAt: live.createdAt,
    openedAt: new Date(Math.min(nowMs, Date.parse(live.dueOn))).toISOString(),
    dueOn: live.dueOn,
    closedAt: live.closedAt,
    status: outcome === "YES" ? "resolved-yes" : outcome === "NO" ? "resolved-no" : "trading",
    liquidity: 40,
    closures: live.closures,
    openIssues: live.openIssues,
    trades: [],
    source: "github",
  };
}

/** One request: is the milestone closed yet, and on which side of due_on? closedAt is GitHub's own close time. */
export async function checkResolution(ref: MilestoneRef, dueOn: string, nowMs: number): Promise<ResolutionCheck> {
  const m = await getMilestoneMeta(ref);
  const outcome = outcomeFor(m.state, m.closed_at, dueOn, nowMs);
  const closedAt = m.state === "closed" ? m.closed_at : null;
  if (outcome === "YES") return { outcome, closedAt, detail: `Milestone closed on GitHub at ${m.closed_at}, before its due date.` };
  if (outcome === "NO") {
    return {
      outcome,
      closedAt,
      detail: m.state === "closed" ? "Milestone closed after its due date." : "The due date passed with the milestone still open.",
    };
  }
  return { outcome: null, closedAt: null, detail: "Milestone is still open on GitHub and the due date has not passed." };
}
