import type { Metadata } from "next";
import { FileCheck } from "@/components/app/file-check";
import { Panel } from "@/components/app/parts";
import { PublicShell } from "@/components/app/public-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Verify a document" };

export default function Page() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-2">
          <h1 className="font-heading text-[32px] font-bold tracking-[-0.035em]">Verify a document</h1>
          <p className="text-[15px] text-muted-foreground">Scan the QR code on any page of an evidence report or certificate, enter its code, or drop a file to check it hasn&apos;t been changed.</p>
        </div>
        <Panel title="Enter the code">
          <form action="/verify/go" className="flex gap-2">
            <Input name="code" required placeholder="8289-9B7B-7241" className="h-11 font-mono uppercase" aria-label="Verification code" />
            <Button type="submit" className="h-11 px-5">Verify</Button>
          </form>
        </Panel>
        <Panel title="Or check a file">
          <FileCheck />
        </Panel>
      </div>
    </PublicShell>
  );
}
