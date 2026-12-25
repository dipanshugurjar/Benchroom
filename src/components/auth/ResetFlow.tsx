"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Notice } from "@/components/ui/primitives";
import { Field, TextInput } from "@/components/ui/form";
import { IconArrowRight, IconCheck } from "@/components/ui/Icons";

export function ResetFlow({ token }: { token: string | null }) {
  return token ? <ConfirmStep token={token} /> : <RequestStep />;
}

function RequestStep() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<
    | { message: string; notice?: string; resetLink?: string }
    | null
  >(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { message?: string; notice?: string; resetLink?: string; error?: string }
        | null;
      if (!res.ok) throw new Error(payload?.error ?? "That request could not be processed.");
      setResult({
        message: payload?.message ?? "If an account exists, a reset link has been created.",
        notice: payload?.notice,
        resetLink: payload?.resetLink,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That request could not be processed.");
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="positive" icon={<IconCheck className="size-4" />}>
          {result.message}
        </Notice>
        {result.notice ? <Notice tone="caution">{result.notice}</Notice> : null}
        {result.resetLink ? (
          <div className="flex flex-col gap-2 rounded-xl border border-hairline bg-[var(--surface-sunken)] px-4 py-3">
            <span className="text-[0.72rem] font-medium uppercase tracking-[0.13em] text-tertiary">
              Your reset link
            </span>
            <a
              href={result.resetLink}
              className="break-all text-[0.82rem] font-medium text-primary underline decoration-[var(--hairline-strong)] underline-offset-4"
            >
              {result.resetLink}
            </a>
          </div>
        ) : null}
        <Link
          href="/signin"
          className="text-[0.85rem] font-medium text-secondary transition-colors hover:text-primary"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      {error ? <Notice tone="critical">{error}</Notice> : null}
      <Field
        label="Email address"
        htmlFor="email"
        hint="We will create a reset link for the address, if an account exists for it."
      >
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
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        <IconArrowRight className="size-[18px]" />
        {busy ? "Creating reset link…" : "Send reset link"}
      </Button>
    </form>
  );
}

function ConfirmStep({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { updated?: boolean; error?: string }
        | null;
      if (!res.ok || !payload?.updated) {
        throw new Error(payload?.error ?? "That reset link is invalid or has expired.");
      }
      setDone(true);
      router.push("/signin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The password could not be updated.");
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="positive" icon={<IconCheck className="size-4" />}>
          Your password has been updated. You can now sign in with it.
        </Notice>
        <Link
          href="/signin"
          className="text-[0.85rem] font-medium text-secondary transition-colors hover:text-primary"
        >
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      {error ? <Notice tone="critical">{error}</Notice> : null}
      <Field
        label="New password"
        htmlFor="password"
        hint="At least 8 characters, including a letter and a number."
      >
        <TextInput
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Choose a new password"
        />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        <IconArrowRight className="size-[18px]" />
        {busy ? "Updating password…" : "Update password"}
      </Button>
    </form>
  );
}
