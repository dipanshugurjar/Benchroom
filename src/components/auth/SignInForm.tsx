"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Divider, Notice } from "@/components/ui/primitives";
import { Field, TextInput } from "@/components/ui/form";
import { IconGavel } from "@/components/ui/Icons";
import { useApp } from "@/components/providers/AppProvider";
import { GoogleButton } from "@/components/auth/GoogleButton";
import type { PublicUser } from "@/lib/types";

export function SignInForm({
  next,
  googleConfigured,
  initialError,
}: {
  next: string;
  googleConfigured: boolean;
  initialError?: string | null;
}) {
  const router = useRouter();
  const { setUser } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { user?: PublicUser; error?: string }
        | null;
      if (!res.ok || !payload?.user) {
        throw new Error(payload?.error ?? "Those credentials were not recognised.");
      }
      setUser(payload.user);
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      {error ? <Notice tone="critical">{error}</Notice> : null}

      <Field label="Email address" htmlFor="email">
        <TextInput
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
      </Field>

      <div className="flex flex-col gap-2">
        <Field label="Password" htmlFor="password">
          <TextInput
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />
        </Field>
        <Link
          href="/reset"
          className="self-end text-[0.78rem] font-medium text-tertiary transition-colors hover:text-secondary"
        >
          Forgot your password?
        </Link>
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        <IconGavel className="size-[18px]" />
        {busy ? "Signing in…" : "Sign In"}
      </Button>

      {googleConfigured ? (
        <>
          <Divider />
          <GoogleButton next={next} configured={googleConfigured} />
        </>
      ) : null}
    </form>
  );
}
