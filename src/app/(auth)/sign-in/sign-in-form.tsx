"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

export function SignInForm() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email: String(fd.get("email")).trim(), password: String(fd.get("password")), rememberMe: fd.get("remember") === "on" });
    if (error) {
      setBusy(false);
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "That email and password don't match an account.");
      return;
    }
    toast.success("Signed in");
    router.push("/go");
    router.refresh();
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="font-heading text-[32px] font-bold tracking-[-0.035em]">Sign in</h1>
        <p className="text-[15px] text-muted-foreground">Use the work email your organisation registered with.</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="email">Work email</FieldLabel>
            <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@cooperative.co.ke" className="h-11 text-[15px]" />
          </Field>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <div className="relative">
              <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="h-11 pr-11 text-[15px]" aria-invalid={!!error} />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="remember" name="remember" defaultChecked />
            <FieldLabel htmlFor="remember" className="font-normal text-muted-foreground">Keep me signed in on this browser</FieldLabel>
          </Field>
        </FieldGroup>
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={busy}>
          {busy ? <Spinner /> : null}
          {busy ? "Signing in" : "Sign in"}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        New organisation?{" "}
        <Link href="/apply" className="font-semibold text-primary underline-offset-4 hover:underline">
          Apply for access
        </Link>
      </p>
      <div className="rounded-xl border bg-card p-4 text-[13px] text-muted-foreground">
        <p className="font-medium text-foreground">Local sample accounts</p>
        <p className="mt-1">Password for all: the <span className="font-mono">SEED_PASSWORD</span> in your .env.local (default Mizizi.Demo.2026).</p>
        <ul className="mt-2 space-y-0.5 font-mono text-[12.5px]">
          <li>jane@gikanda.example · co-op admin</li>
          <li>mary@gikanda.example · factory clerk</li>
          <li>daniel@kahawa-export.example · exporter</li>
        </ul>
      </div>
    </div>
  );
}
