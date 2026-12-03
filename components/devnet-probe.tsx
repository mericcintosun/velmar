"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtTime } from "@/lib/model";
import { PM_AMM_PROGRAM_ID } from "@/lib/pm-amm";
import { explorerUrl, probePmAmmProgram, readRoomRecord, rpcEndpoint, type ProgramProbe, type RoomRecord } from "@/lib/solana";

/** Live devnet read: the pm-AMM program and (when deployed) this room's Velmar record. */
export function DevnetProbe({ repo, milestoneNumber }: { repo?: string; milestoneNumber?: number }) {
  const [probe, setProbe] = useState<ProgramProbe | null>(null);
  const [record, setRecord] = useState<RoomRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    probePmAmmProgram()
      .then((p) => live && setProbe(p))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Devnet RPC did not answer."));
    if (repo && milestoneNumber) {
      readRoomRecord(repo, milestoneNumber)
        .then((r) => live && setRecord(r))
        .catch(() => live && setRecord({ source: "mock", reason: "Room record read failed on devnet." }));
    }
    return () => {
      live = false;
    };
  }, [repo, milestoneNumber]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>On Solana devnet</CardTitle>
        <CardDescription>Read live through the {rpcEndpoint().label}.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!probe && !error && <p className="text-deep">Asking devnet for the pm-AMM program account...</p>}
        {error && (
          <p className="rounded-md bg-bad p-3">
            {error} The room keeps working on the local pm-AMM curve; retry by reloading.
          </p>
        )}
        {probe && (
          <div className="space-y-2">
            <p>
              <Badge variant={probe.executable ? "ok" : "bad"}>{probe.executable ? "executable" : "not executable"}</Badge>{" "}
              pm-AMM program{" "}
              <a className="break-all underline underline-offset-2" href={explorerUrl("address", PM_AMM_PROGRAM_ID)} target="_blank" rel="noreferrer">
                {PM_AMM_PROGRAM_ID}
              </a>{" "}
              at slot {probe.slot.toLocaleString("en-US")}.
            </p>
            {probe.recent.length > 0 && (
              <ul className="space-y-1 text-deep">
                {probe.recent.slice(0, 3).map((s) => (
                  <li key={s.signature}>
                    <a className="break-all underline underline-offset-2" href={explorerUrl("tx", s.signature)} target="_blank" rel="noreferrer">
                      {s.signature.slice(0, 10)}...
                    </a>{" "}
                    {s.blockTime ? fmtTime(s.blockTime * 1000) : "time unknown"}
                    {s.failed ? " (failed)" : ""}
                  </li>
                ))}
              </ul>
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
