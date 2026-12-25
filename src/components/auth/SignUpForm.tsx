"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Divider, Notice } from "@/components/ui/primitives";
import { Field, TextInput } from "@/components/ui/form";
import { IconArrowRight, IconShield } from "@/components/ui/Icons";
import { useApp } from "@/components/providers/AppProvider";
import { GoogleButton } from "@/components/auth/GoogleButton";
import type { PublicUser } from "@/lib/types";

export function SignUpForm({
  next,
  googleConfigured,
}: {
  next: string;
  googleConfigured: boolean;
}) {
  const router = useRouter();
  const { setUser } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { user?: PublicUser; error?: string }
        | null;
      if (!res.ok || !payload?.user) {
        throw new Error(payload?.error ?? "Your account could not be created. Please try again.");
      }
      setUser(payload.user);
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      {error ? <Notice tone="critical">{error}</Notice> : null}

      <Field label="Your name" htmlFor="name">
        <TextInput
          id="name"
          name="name"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Adv. A. Sharma"
        />
      </Field>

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

      <Field
        label="Password"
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
          placeholder="Choose a password"
        />
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        <IconArrowRight className="size-[18px]" />
        {busy ? "Creating your account…" : "Create account"}
      </Button>

      {googleConfigured ? (
        <>
          <Divider />
          <GoogleButton next={next} configured={googleConfigured} />
        </>
      ) : null}

      <p className="flex items-start gap-2 text-[0.76rem] leading-relaxed text-tertiary">
        <IconShield className="mt-0.5 size-3.5 shrink-0" />
        Microphone audio and camera video are never recorded or stored. You can delete your session
        history or your whole account at any time.{" "}
        <Link href="/privacy" className="underline decoration-[var(--hairline-strong)] underline-offset-2">
          Read more
        </Link>
      </p>
    </form>
  );
}
