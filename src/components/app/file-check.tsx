"use client";

import { FileCheck2, Upload } from "lucide-react";
import { useState } from "react";
import { Status } from "@/components/app/parts";
import { Spinner } from "@/components/ui/spinner";
import { checkHashAction, type HashCheck } from "@/lib/actions/verify";
import { cn } from "cn";

/** Hashes a file in the browser and asks the server whether it matches an issued file. */
export function FileCheck({ expectCode }: { expectCode?: string }) {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [res, setRes] = useState<(HashCheck & { name: string; sha: string }) | null>(null);

  async function check(f: File) {
    setBusy(true);
    try {
      const buf = await f.arrayBuffer();
      const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
      setRes({ ...(await checkHashAction(sha)), name: f.name, sha });
    } finally {
      setBusy(false);
    }
  }

  const otherPack = res?.match && expectCode && res.verifyCode !== expectCode;
  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files[0];
          if (f) void check(f);
        }}
        className={cn("flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center text-sm text-muted-foreground transition-colors", drag ? "border-primary bg-soft" : "hover:bg-muted/60")}
      >
        {busy ? <Spinner /> : <Upload className="size-5" />}
        <span>
          <span className="font-medium text-foreground">Drop a file from the pack</span> or click to choose
        </span>
        <span className="text-xs">PDF, GeoJSON or CSV. It&apos;s checked in your browser and never uploaded.</span>
        <input type="file" className="sr-only" onChange={(e) => e.target.files?.[0] && check(e.target.files[0])} />
      </label>
      {res ? (
        <div className={cn("rounded-xl px-4 py-3 text-sm", res.match && !otherPack ? (res.status === "superseded" ? "bg-warn-soft" : "bg-ok-soft") : "bg-destructive/10")}>
          <p className="flex items-center gap-2 font-medium">
            <FileCheck2 className="size-4" /> {res.name}
          </p>
          {res.match ? (
            otherPack ? (
              <Status tone="err" plain className="mt-1 items-start whitespace-normal">This file belongs to a different pack ({res.pack} v{res.version})</Status>
            ) : (
              <p className="mt-1">
                {res.status === "superseded" ? <Status tone="warn" plain className="items-start whitespace-normal">Matches {res.file} from {res.pack} v{res.version}, which has been superseded</Status> : <Status tone="ok" plain className="items-start whitespace-normal">Matches {res.file} issued by {res.issuer} in {res.pack} v{res.version}, byte for byte</Status>}
              </p>
            )
          ) : (
            <Status tone="err" plain className="mt-1 items-start whitespace-normal">No match. This file was changed after it was issued, or wasn&apos;t issued through Mizizi Trace.</Status>
          )}
          <p className="mt-1 font-mono text-[11px] break-all text-muted-foreground">SHA-256 {res.sha}</p>
        </div>
      ) : null}
    </div>
  );
}
