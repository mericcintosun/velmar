// A synchronous in-flight lock for every write: open:<room>, swap:<market>, claim:<market>,
// settle:<market>. The key is taken before the first await, so a double click, a second
// effect run or a re-render can never start the same write twice in one tab.

const inFlight = new Set<string>();

export type Guarded<T> = { ran: true; value: T } | { ran: false };

/** Runs fn unless a write with the same key is already in flight in this tab. */
export async function runOnce<T>(key: string, fn: () => Promise<T>): Promise<Guarded<T>> {
  if (inFlight.has(key)) return { ran: false };
  inFlight.add(key);
  try {
    return { ran: true, value: await fn() };
  } finally {
    inFlight.delete(key);
  }
}

export function isRunning(key: string): boolean {
  return inFlight.has(key);
}
