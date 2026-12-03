// Seed rooms: one prediction room per GitHub milestone. The repos are fictional
// teams, so their rooms render from this file; any real public milestone URL
// pasted into /forecast is read live from the GitHub API instead.

export type Side = "YES" | "NO";
export type RoomStatus = "trading" | "resolved-yes" | "resolved-no";

export interface Closure {
  number: number;
  closedAt: string;
}

export interface OpenIssue {
  number: number;
  title: string;
  assignee: string | null;
}

export interface Trade {
  at: string;
  trader: string;
  side: Side;
  /** mUSDC spent (devnet play money). */
  amount: number;
}

export interface Room {
  /** owner--repo--milestoneNumber, also the share URL segment. */
  id: string;
  repo: string;
  milestoneNumber: number;
  milestoneTitle: string;
  team: string;
  members: number;
  createdAt: string;
  openedAt: string;
  dueOn: string;
  closedAt: string | null;
  status: RoomStatus;
  /** pm-AMM liquidity scale L, in mUSDC per square-root day. */
  liquidity: number;
  closures: Closure[];
  openIssues: OpenIssue[];
  trades: Trade[];
  source: "seed" | "github";
}

/** The clock the seed rooms are frozen at, so server and browser render the same numbers. */
export const SEED_NOW = "2026-12-03T15:00:00Z";

export const FEATURED_ROOM_ID = "tidepool-labs--harbor--14";

const cl = (pairs: [number, string][]): Closure[] => pairs.map(([number, closedAt]) => ({ number, closedAt }));

export const rooms: Room[] = [
  {
    id: "tidepool-labs--harbor--14",
    repo: "tidepool-labs/harbor",
    milestoneNumber: 14,
    milestoneTitle: "Harbor v2.4.0",
    team: "Tidepool Labs",
    members: 7,
    createdAt: "2026-11-17T09:00:00Z",
    openedAt: "2026-11-29T10:00:00Z",
    dueOn: "2026-12-12T23:00:00Z",
    closedAt: null,
    status: "trading",
    liquidity: 40,
    closures: cl([
      [388, "2026-11-18T15:12:00Z"],
      [391, "2026-11-19T11:40:00Z"],
      [386, "2026-11-20T09:05:00Z"],
      [395, "2026-11-21T16:30:00Z"],
      [397, "2026-11-23T10:22:00Z"],
      [399, "2026-11-24T13:48:00Z"],
      [402, "2026-11-25T17:10:00Z"],
      [390, "2026-11-26T08:55:00Z"],
      [404, "2026-11-27T14:02:00Z"],
      [406, "2026-11-28T19:31:00Z"],
      [408, "2026-11-30T12:15:00Z"],
      [410, "2026-12-01T10:44:00Z"],
      [411, "2026-12-02T15:27:00Z"],
      [413, "2026-12-03T09:18:00Z"],
    ]),
    openIssues: [
      { number: 398, title: "Migrate connection pool to async drivers", assignee: "ines.r" },
      { number: 401, title: "Retry budget leaks under partial outage", assignee: "jonas.w" },
      { number: 405, title: "TLS session resumption breaks on ALPN mismatch", assignee: "priya.s" },
      { number: 409, title: "Upgrade guide from 2.3", assignee: null },
      { number: 412, title: "Flaky integration test: harbor-proxy restart", assignee: "theo.m" },
      { number: 414, title: "Backpressure when upstream returns 503 storms", assignee: "jonas.w" },
      { number: 415, title: "Expose per-route metrics in the admin API", assignee: null },
      { number: 416, title: "Release notes and changelog for 2.4.0", assignee: "ines.r" },
    ],
    trades: [
      { at: "2026-11-29T14:00:00Z", trader: "ines.r", side: "YES", amount: 10 },
      { at: "2026-11-30T11:30:00Z", trader: "theo.m", side: "YES", amount: 15 },
      { at: "2026-12-01T09:15:00Z", trader: "jonas.w", side: "NO", amount: 25 },
      { at: "2026-12-02T10:40:00Z", trader: "priya.s", side: "NO", amount: 20 },
      { at: "2026-12-02T18:05:00Z", trader: "theo.m", side: "YES", amount: 8 },
      { at: "2026-12-03T10:20:00Z", trader: "jonas.w", side: "NO", amount: 20 },
    ],
    source: "seed",
  },
  {
    id: "quillstack--quill--9",
    repo: "quillstack/quill",
    milestoneNumber: 9,
    milestoneTitle: "Quill 1.0 RC",
    team: "Quillstack",
    members: 5,
    createdAt: "2026-11-10T08:00:00Z",
    openedAt: "2026-11-20T09:00:00Z",
    dueOn: "2026-12-08T18:00:00Z",
    closedAt: null,
    status: "trading",
    liquidity: 35,
    closures: cl([
      [204, "2026-11-11T10:00:00Z"],
      [207, "2026-11-12T15:30:00Z"],
      [203, "2026-11-13T09:10:00Z"],
      [210, "2026-11-14T17:45:00Z"],
      [212, "2026-11-16T11:20:00Z"],
      [209, "2026-11-17T14:00:00Z"],
      [215, "2026-11-18T10:35:00Z"],
      [216, "2026-11-19T16:50:00Z"],
      [218, "2026-11-21T09:25:00Z"],
      [214, "2026-11-22T13:15:00Z"],
      [220, "2026-11-24T11:05:00Z"],
      [221, "2026-11-25T15:40:00Z"],
      [223, "2026-11-26T10:10:00Z"],
      [219, "2026-11-27T12:30:00Z"],
      [225, "2026-11-29T16:20:00Z"],
      [226, "2026-11-30T09:45:00Z"],
      [227, "2026-12-01T14:55:00Z"],
      [229, "2026-12-02T17:05:00Z"],
    ]),
    openIssues: [
      { number: 224, title: "Collaborative cursor desync after reconnect", assignee: "lena.h" },
      { number: 228, title: "Export to PDF drops footnotes", assignee: "marco.d" },
      { number: 230, title: "Release checklist for 1.0 RC", assignee: null },
    ],
    trades: [
      { at: "2026-11-20T12:00:00Z", trader: "lena.h", side: "YES", amount: 10 },
      { at: "2026-11-23T10:00:00Z", trader: "marco.d", side: "YES", amount: 12 },
      { at: "2026-11-27T15:00:00Z", trader: "ayo.b", side: "NO", amount: 10 },
      { at: "2026-11-30T11:00:00Z", trader: "lena.h", side: "YES", amount: 15 },
      { at: "2026-12-02T09:30:00Z", trader: "sven.k", side: "YES", amount: 10 },
    ],
    source: "seed",
  },
  {
    id: "fernwood-oss--loam--22",
    repo: "fernwood-oss/loam",
    milestoneNumber: 22,
    milestoneTitle: "Loam 0.9 storage engine",
    team: "Fernwood OSS",
    members: 9,
    createdAt: "2026-11-05T09:00:00Z",
    openedAt: "2026-11-26T09:00:00Z",
    dueOn: "2026-12-19T23:00:00Z",
    closedAt: null,
    status: "trading",
    liquidity: 45,
    closures: cl([
      [512, "2026-11-07T11:00:00Z"],
      [515, "2026-11-10T16:20:00Z"],
      [509, "2026-11-13T10:40:00Z"],
      [518, "2026-11-17T14:10:00Z"],
      [521, "2026-11-20T09:55:00Z"],
      [517, "2026-11-24T15:30:00Z"],
      [524, "2026-11-27T11:15:00Z"],
      [526, "2026-11-30T17:40:00Z"],
      [527, "2026-12-02T10:05:00Z"],
    ]),
    openIssues: [
      { number: 511, title: "Compaction stalls with more than 64 SSTables", assignee: "rafael.o" },
      { number: 519, title: "WAL fsync batching on Linux 6.x", assignee: null },
      { number: 522, title: "Bloom filter false positive rate above spec", assignee: "mei.t" },
      { number: 523, title: "Crash recovery test matrix", assignee: "rafael.o" },
      { number: 528, title: "Tuning guide for 0.9", assignee: null },
      { number: 529, title: "Benchmark harness for range scans", assignee: "kofi.a" },
      { number: 530, title: "Remove the deprecated v1 manifest reader", assignee: "mei.t" },
      { number: 531, title: "Checksum mismatch on ARM builds", assignee: null },
      { number: 532, title: "0.9 release notes", assignee: null },
    ],
    trades: [
      { at: "2026-11-26T14:00:00Z", trader: "rafael.o", side: "YES", amount: 20 },
      { at: "2026-11-28T10:00:00Z", trader: "mei.t", side: "YES", amount: 15 },
      { at: "2026-12-01T16:00:00Z", trader: "kofi.a", side: "NO", amount: 5 },
      { at: "2026-12-02T12:00:00Z", trader: "rafael.o", side: "YES", amount: 20 },
    ],
    source: "seed",
  },
  {
    id: "birchline--ledgerkit--5",
    repo: "birchline/ledgerkit",
    milestoneNumber: 5,
    milestoneTitle: "LedgerKit SOC 2 audit export",
    team: "Birchline",
    members: 4,
    createdAt: "2026-11-20T09:00:00Z",
    openedAt: "2026-11-27T10:00:00Z",
    dueOn: "2026-12-05T17:00:00Z",
    closedAt: null,
    status: "trading",
    liquidity: 30,
    closures: cl([
      [61, "2026-11-21T13:00:00Z"],
      [63, "2026-11-23T10:30:00Z"],
      [58, "2026-11-24T16:45:00Z"],
      [66, "2026-11-26T11:20:00Z"],
      [64, "2026-11-28T15:10:00Z"],
      [67, "2026-12-01T09:40:00Z"],
      [69, "2026-12-02T14:25:00Z"],
    ]),
    openIssues: [
      { number: 65, title: "Signed export bundle for auditors", assignee: "hana.y" },
      { number: 70, title: "Retention policy per workspace", assignee: "omar.f" },
    ],
    trades: [
      { at: "2026-11-27T15:00:00Z", trader: "hana.y", side: "YES", amount: 10 },
      { at: "2026-11-30T10:00:00Z", trader: "omar.f", side: "NO", amount: 10 },
      { at: "2026-12-02T16:00:00Z", trader: "claire.n", side: "NO", amount: 8 },
      { at: "2026-12-03T09:00:00Z", trader: "hana.y", side: "YES", amount: 5 },
    ],
    source: "seed",
  },
  {
    id: "ostrava-games--tilemap--7",
    repo: "ostrava-games/tilemap",
    milestoneNumber: 7,
    milestoneTitle: "Tilemap 0.6",
    team: "Ostrava Games",
    members: 3,
    createdAt: "2026-11-14T09:00:00Z",
    openedAt: "2026-11-21T09:00:00Z",
    dueOn: "2026-12-15T22:00:00Z",
    closedAt: null,
    status: "trading",
    liquidity: 30,
    closures: cl([
      [88, "2026-11-15T12:00:00Z"],
      [91, "2026-11-18T16:30:00Z"],
      [86, "2026-11-22T10:15:00Z"],
      [93, "2026-11-26T14:40:00Z"],
      [95, "2026-11-30T11:05:00Z"],
      [96, "2026-12-02T15:50:00Z"],
    ]),
    openIssues: [
      { number: 90, title: "Isometric layer sorting", assignee: "petra.n" },
      { number: 92, title: "Tiled .tmx import for animated tiles", assignee: "dusan.k" },
      { number: 94, title: "WebGPU renderer fallback", assignee: null },
      { number: 97, title: "Chunk streaming for 4k maps", assignee: "petra.n" },
      { number: 98, title: "0.6 migration notes", assignee: null },
    ],
    trades: [
      { at: "2026-11-21T15:00:00Z", trader: "petra.n", side: "YES", amount: 10 },
      { at: "2026-11-25T11:00:00Z", trader: "dusan.k", side: "YES", amount: 8 },
      { at: "2026-11-29T16:00:00Z", trader: "ema.s", side: "NO", amount: 6 },
      { at: "2026-12-02T10:00:00Z", trader: "dusan.k", side: "YES", amount: 10 },
    ],
    source: "seed",
  },
  {
    id: "lanternhq--lantern--40",
    repo: "lanternhq/lantern",
    milestoneNumber: 40,
    milestoneTitle: "Lantern 5.0 accessibility pass",
    team: "Lantern HQ",
    members: 11,
    createdAt: "2026-11-12T09:00:00Z",
    openedAt: "2026-12-01T09:00:00Z",
    dueOn: "2026-12-22T23:00:00Z",
    closedAt: null,
    status: "trading",
    liquidity: 50,
    closures: cl([
      [2301, "2026-11-13T11:00:00Z"],
      [2304, "2026-11-15T15:20:00Z"],
      [2298, "2026-11-17T10:05:00Z"],
      [2307, "2026-11-19T13:45:00Z"],
      [2309, "2026-11-21T16:10:00Z"],
      [2303, "2026-11-24T09:30:00Z"],
      [2311, "2026-11-26T14:55:00Z"],
      [2312, "2026-11-28T11:20:00Z"],
      [2314, "2026-11-30T15:35:00Z"],
      [2316, "2026-12-01T12:00:00Z"],
      [2317, "2026-12-02T16:40:00Z"],
    ]),
    openIssues: [
      { number: 2310, title: "Focus trap in the command palette", assignee: "yara.b" },
      { number: 2313, title: "Screen reader labels for chart widgets", assignee: "yara.b" },
      { number: 2315, title: "Reduced motion for the onboarding tour", assignee: "chen.w" },
      { number: 2318, title: "Color contrast in the dark sidebar", assignee: null },
      { number: 2319, title: "Keyboard reorder for kanban columns", assignee: "chen.w" },
      { number: 2320, title: "Audit report for the VPAT", assignee: "ola.d" },
      { number: 2321, title: "5.0 accessibility changelog", assignee: null },
    ],
    trades: [
      { at: "2026-12-01T14:00:00Z", trader: "yara.b", side: "YES", amount: 12 },
      { at: "2026-12-02T10:30:00Z", trader: "chen.w", side: "NO", amount: 8 },
      { at: "2026-12-03T09:45:00Z", trader: "ola.d", side: "YES", amount: 10 },
    ],
    source: "seed",
  },
  {
    id: "kestrel-dev--kestrel-cli--31",
    repo: "kestrel-dev/kestrel-cli",
    milestoneNumber: 31,
    milestoneTitle: "Kestrel CLI 3.2",
    team: "Kestrel",
    members: 6,
    createdAt: "2026-11-01T09:00:00Z",
    openedAt: "2026-11-12T09:00:00Z",
    dueOn: "2026-11-30T23:00:00Z",
    closedAt: "2026-11-28T16:40:00Z",
    status: "resolved-yes",
    liquidity: 35,
    closures: cl([
      [740, "2026-11-03T10:00:00Z"],
      [742, "2026-11-05T14:30:00Z"],
      [745, "2026-11-07T11:10:00Z"],
      [741, "2026-11-10T16:00:00Z"],
      [748, "2026-11-13T09:20:00Z"],
      [750, "2026-11-16T15:45:00Z"],
      [747, "2026-11-19T10:30:00Z"],
      [752, "2026-11-21T13:05:00Z"],
      [753, "2026-11-24T11:50:00Z"],
      [755, "2026-11-26T17:15:00Z"],
      [756, "2026-11-27T12:40:00Z"],
      [758, "2026-11-28T16:20:00Z"],
    ]),
    openIssues: [],
    trades: [
      { at: "2026-11-12T14:00:00Z", trader: "nadia.p", side: "YES", amount: 10 },
      { at: "2026-11-17T10:00:00Z", trader: "felix.g", side: "NO", amount: 12 },
      { at: "2026-11-22T11:00:00Z", trader: "nadia.p", side: "YES", amount: 15 },
      { at: "2026-11-26T09:00:00Z", trader: "tomas.r", side: "YES", amount: 10 },
    ],
    source: "seed",
  },
  {
    id: "mossbank--payroll-web--12",
    repo: "mossbank/payroll-web",
    milestoneNumber: 12,
    milestoneTitle: "Q4 payroll rewrite",
    team: "Mossbank Payroll",
    members: 8,
    createdAt: "2026-10-20T09:00:00Z",
    openedAt: "2026-11-03T09:00:00Z",
    dueOn: "2026-11-25T23:00:00Z",
    closedAt: null,
    status: "resolved-no",
    liquidity: 40,
    closures: cl([
      [1201, "2026-10-22T10:00:00Z"],
      [1204, "2026-10-24T15:00:00Z"],
      [1199, "2026-10-28T11:30:00Z"],
      [1207, "2026-10-31T14:10:00Z"],
      [1210, "2026-11-04T09:50:00Z"],
      [1205, "2026-11-08T16:25:00Z"],
      [1212, "2026-11-12T10:40:00Z"],
      [1214, "2026-11-17T13:30:00Z"],
      [1216, "2026-11-20T15:05:00Z"],
      [1218, "2026-11-24T11:45:00Z"],
    ]),
    openIssues: [
      { number: 1209, title: "Tax table import for 2027 brackets", assignee: "gwen.l" },
      { number: 1213, title: "Off-cycle payment approvals", assignee: "raj.v" },
      { number: 1217, title: "Pay stub PDF accessibility", assignee: null },
      { number: 1219, title: "Cutover runbook", assignee: "gwen.l" },
    ],
    trades: [
      { at: "2026-11-03T13:00:00Z", trader: "gwen.l", side: "YES", amount: 10 },
      { at: "2026-11-10T10:00:00Z", trader: "raj.v", side: "NO", amount: 15 },
      { at: "2026-11-18T14:00:00Z", trader: "lucia.m", side: "NO", amount: 12 },
      { at: "2026-11-23T09:00:00Z", trader: "gwen.l", side: "NO", amount: 10 },
    ],
    source: "seed",
  },
];

export function getRoom(id: string): Room | undefined {
  return rooms.find((r) => r.id === id);
}
