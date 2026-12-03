"use client";

import { useCallback, useEffect, useState } from "react";
import { AddressChip } from "@/components/address-chip";
import { EmptyState, ErrorState, SkeletonBlock } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FALLBACK_ROOM_HREF } from "@/lib/adapter/real";
import { fmtTime } from "@/lib/model";
import { PM_AMM_PROGRAM_ID } from "@/lib/pm-amm";
import { explorerUrl, probePmAmmProgram, readRoomRecord, rpcEndpoint, type ProgramProbe, type RoomRecord } from "@/lib/solana";

/** Live devnet read: the pm-AMM program and (when deployed) this room's Velmar record. */
export function DevnetProbe({ repo, milestoneNumber }: { repo?: string; milestoneNumber?: number }) {
  const [probe, setProbe] = useState<ProgramProbe | null>(null);
  const [record, setRecord] = useState<RoomRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    setProbe(null);
    probePmAmmProgram()
      .then((p) => live && setProbe(p))
      .catch(() => live && setError("Devnet RPC did not answer the program read."));
    if (repo && milestoneNumber) {
      readRoomRecord(repo, milestoneNumber)
        .then((r) => live && setRecord(r))
        .catch(() => live && setRecord({ source: "mock", reason: "Room record read failed on devnet." }));
    }
    return () => {
      live = false;
    };
  }, [repo, milestoneNumber, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>On Solana devnet</CardTitle>
        <CardDescription>Read live through the {rpcEndpoint().label}.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!probe && !error && (
          <div className="space-y-2">
            <p role="status" className="text-deep">
              Asking devnet for the pm-AMM program account...
            </p>
            <SkeletonBlock className="h-4 w-3/4 bg-primary" />
            <SkeletonBlock className="h-4 w-1/2 bg-primary" />
          </div>
        )}
        {error && (
          <ErrorState message={`${error} The room keeps working on the local pm-AMM curve.`} retryLabel="Ask devnet again" onRetry={retry} />
        )}
        {probe && (
          <div className="space-y-2">
            <p>
              <Badge variant={probe.executable ? "ok" : "bad"}>{probe.executable ? "executable" : "not executable"}</Badge>{" "}
              at slot {probe.slot.toLocaleString("en-US")}.
            </p>
            <p>
              <AddressChip address={PM_AMM_PROGRAM_ID} label="pm-AMM program" tone="card" />
            </p>
            {probe.recent.length > 0 ? (
              <ul className="space-y-1 text-deep">
                {probe.recent.slice(0, 3).map((s) => (
                  <li key={s.signature}>
                    <a className="inline-flex min-h-11 items-center break-all underline underline-offset-2" href={explorerUrl("tx", s.signature)} target="_blank" rel="noopener noreferrer">
                      {s.signature.slice(0, 10)}...
                    </a>{" "}
                    {s.blockTime ? fmtTime(s.blockTime * 1000) : "time unknown"}
                    {s.failed ? " (failed)" : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                tone="card"
                message="No recent transactions on the program. Trade in the example room to see how a room moves."
                ctaLabel="Open the example room"
                ctaHref={FALLBACK_ROOM_HREF}
              />
            )}
          </div>
        )}
        {record && (
          <p className="break-all border-t border-line/50 pt-3">
            {record.source === "mock"
              ? `Velmar room record: ${record.reason}`
              : record.exists
                ? `Velmar room record ${record.address.slice(0, 8)}...: model ${(record.modelBps / 100).toFixed(1)}%, ${record.resolved ? (record.outcomeYes ? "resolved YES" : "resolved NO") : "open"}.`
                : `No Velmar room record at ${record.address.slice(0, 8)}... yet.`}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
