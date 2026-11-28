import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getContext, homeFor } from "@/lib/session";

export const instant = false;

/** After sign-in: send people to their workspace, or to the review page if their organisation isn't approved yet. */
export default function Go() {
  return (
    <Suspense>
      <Route />
    </Suspense>
  );
}

async function Route() {
  const ctx = await getContext();
  if (!ctx) redirect("/sign-in?expired=1");
  redirect(ctx.org.status === "approved" ? homeFor(ctx.org.kind) : "/pending");
  return null;
}
