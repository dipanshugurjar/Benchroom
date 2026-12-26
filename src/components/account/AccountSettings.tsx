"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Divider,
  Eyebrow,
  Notice,
  SectionHeading,
} from "@/components/ui/primitives";
import { Field, Switch, TextInput, ChoiceGroup, type ChoiceOption } from "@/components/ui/form";
import { Reveal } from "@/components/ui/Reveal";
import { Modal } from "@/components/ui/Modal";
import {
  IconCheck,
  IconDownload,
  IconShield,
  IconTrash,
  IconUser,
} from "@/components/ui/Icons";
import { useApp } from "@/components/providers/AppProvider";
import {
  AI_ROLE_LABELS,
  DIFFICULTIES,
  MODE_LABELS,
  type AiRole,
  type Difficulty,
  type PracticeMode,
  type PublicUser,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";

export function AccountSettings({
  user,
  counts,
}: {
  user: PublicUser;
  counts: { sessions: number; scorecards: number; bookmarks: number };
}) {
  const router = useRouter();
  const { setUser, signOut } = useApp();

  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);

  const [prefs, setPrefs] = useState(user.preferences);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "history" | "account">(null);

  async function patch(payload: Record<string, unknown>) {
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as
      | { user?: PublicUser; error?: string }
      | null;
    if (!res.ok || !data?.user) throw new Error(data?.error ?? "That change could not be saved.");
    setUser(data.user);
    return data.user;
  }

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    setSavingName(true);
    setError(null);
    setNameSaved(false);
    try {
      await patch({ name });
      setNameSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That change could not be saved.");
    } finally {
      setSavingName(false);
    }
  }

  async function savePreferences(next: Partial<typeof prefs>) {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    setSavingPrefs(true);
    setError(null);
    setPrefsSaved(false);
    try {
      await patch({ preferences: next });
      setPrefsSaved(true);
    } catch (err) {
      setPrefs({ ...prefs });
      setError(err instanceof Error ? err.message : "That preference could not be saved.");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function runConfirmed() {
    if (!confirm) return;
    setBusy(true);
    setError(null);
    try {
      if (confirm === "history") {
        const res = await fetch("/api/account/history", { method: "DELETE" });
        if (!res.ok) throw new Error("Your history could not be cleared.");
        setConfirm(null);
        router.refresh();
      } else {
        const res = await fetch("/api/account", { method: "DELETE" });
        if (!res.ok) throw new Error("Your account could not be deleted.");
        setConfirm(null);
        setUser(null);
        window.location.href = "/";
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "That action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const difficultyOptions: ChoiceOption<Difficulty>[] = DIFFICULTIES.map((d) => ({
    value: d,
    label: d,
  }));
  const modeOptions: ChoiceOption<PracticeMode>[] = (
    Object.keys(MODE_LABELS) as PracticeMode[]
  ).map((m) => ({ value: m, label: MODE_LABELS[m] }));
  const aiRoleOptions: ChoiceOption<AiRole>[] = (
    Object.keys(AI_ROLE_LABELS) as AiRole[]
  ).map((r) => ({ value: r, label: AI_ROLE_LABELS[r] }));

  return (
    <div className="flex flex-col gap-10">
      {error ? <Notice tone="critical">{error}</Notice> : null}

      {/* Profile */}
      <Reveal as="section" aria-label="Your profile" variant="up" className="flex flex-col gap-5">
        <SectionHeading title="Your profile" />
        <Card className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-[var(--surface-sunken)] text-secondary">
              <IconUser className="size-5" />
            </span>
            <div className="flex flex-col">
              <span className="text-[0.95rem] font-medium text-primary">{user.name}</span>
              <span className="text-[0.8rem] text-tertiary">{user.email}</span>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Badge tone={user.provider === "google" ? "accent" : "neutral"}>
                {user.provider === "google" ? "Google account" : "Email and password"}
              </Badge>
              <Badge>Member since {formatDate(user.createdAt)}</Badge>
            </div>
          </div>

          <Divider />

          <form className="flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={saveName}>
            <Field label="Display name" htmlFor="display-name" className="flex-1">
              <TextInput
                id="display-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameSaved(false);
                }}
                autoComplete="name"
              />
            </Field>
            <Button type="submit" variant="secondary" size="md" disabled={savingName || name === user.name}>
              {savingName ? "Saving…" : "Save name"}
            </Button>
          </form>
          {nameSaved ? (
            <Notice tone="positive" icon={<IconCheck className="size-4" />}>
              Your name has been updated.
            </Notice>
          ) : null}
          <Field label="Email address" htmlFor="email-readonly" hint="Your email address cannot be changed here.">
            <TextInput id="email-readonly" value={user.email} readOnly disabled />
          </Field>
        </Card>
      </Reveal>

      {/* Preferences */}
      <Reveal as="section" aria-label="Practice preferences" variant="up" className="flex flex-col gap-5">
        <SectionHeading
          title="Practice preferences"
          description="These set the defaults every time you configure a new session."
        />
        <Card className="flex flex-col gap-6">
          <ChoiceGroup
            name="default-difficulty"
            legend="Default difficulty"
            columns={2}
            options={difficultyOptions}
            value={prefs.defaultDifficulty}
            onChange={(value) => void savePreferences({ defaultDifficulty: value })}
          />
          <ChoiceGroup
            name="default-mode"
            legend="Default practice mode"
            columns={3}
            options={modeOptions}
            value={prefs.defaultMode}
            onChange={(value) => void savePreferences({ defaultMode: value })}
          />
          <ChoiceGroup
            name="default-ai-role"
            legend="Default AI role"
            columns={2}
            options={aiRoleOptions}
            value={prefs.defaultAiRole}
            onChange={(value) => void savePreferences({ defaultAiRole: value })}
          />
          <Divider />
          <Switch
            id="hide-judgment-pref"
            checked={prefs.hideJudgmentWhilePractising}
            onChange={(value) =>
              void savePreferences({ hideJudgmentWhilePractising: value })
            }
            label="Hide the judgment while I practise by default"
            description="Recommended for scored practice: you argue from the facts and issues rather than from the reported decision."
          />
          {savingPrefs ? (
            <p className="text-[0.78rem] text-tertiary">Saving…</p>
          ) : prefsSaved ? (
            <Notice tone="positive" icon={<IconCheck className="size-4" />}>
              Preferences saved.
            </Notice>
          ) : null}
        </Card>
      </Reveal>

      {/* Privacy */}
      <Reveal as="section" aria-label="Privacy" variant="up" className="flex flex-col gap-5">
        <SectionHeading title="Recording and privacy" />
        <Card className="flex flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconShield className="size-4" />
            <Eyebrow>Default posture</Eyebrow>
          </span>
          <p className="text-[0.9rem] leading-relaxed text-secondary">
            Microphone audio and camera video are processed entirely in your browser and are never
            recorded or stored. Only the text transcript of a session is kept, so that it can be
            scored and reviewed. You may practise every session with the camera switched off.
          </p>
          <Link
            href="/privacy"
            className="text-[0.85rem] font-medium text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
          >
            Read the full privacy note
          </Link>
        </Card>
      </Reveal>

      {/* Data controls */}
      <Reveal as="section" aria-label="Your data" variant="up" className="flex flex-col gap-5">
        <SectionHeading
          title="Your data"
          description="Benchroom keeps only what it needs to practise and score your sessions."
        />
        <Card className="flex flex-col gap-5">
          <dl className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-1">
              <dt className="text-[0.7rem] font-medium uppercase tracking-[0.13em] text-tertiary">
                Sessions
              </dt>
              <dd className="text-[1.3rem] font-semibold text-primary">{counts.sessions}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-[0.7rem] font-medium uppercase tracking-[0.13em] text-tertiary">
                Scorecards
              </dt>
              <dd className="text-[1.3rem] font-semibold text-primary">{counts.scorecards}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-[0.7rem] font-medium uppercase tracking-[0.13em] text-tertiary">
                Bookmarks
              </dt>
              <dd className="text-[1.3rem] font-semibold text-primary">{counts.bookmarks}</dd>
            </div>
          </dl>

          <Divider />

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/api/account"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-hairline bg-[var(--surface-sunken)] px-4 text-[0.875rem] font-medium text-primary transition-colors hover:border-hairline-strong"
            >
              <IconDownload className="size-4" />
              Download my data
            </a>
            <Button variant="ghost" size="md" onClick={() => setConfirm("history")}>
              <IconTrash className="size-4" />
              Clear practice history
            </Button>
            <Button variant="danger" size="md" onClick={() => setConfirm("account")}>
              Delete account
            </Button>
          </div>
          <p className="text-[0.78rem] leading-relaxed text-tertiary">
            Clearing your history removes every session, transcript and scorecard but keeps your
            account and bookmarks. Deleting your account removes everything irreversibly.
          </p>
        </Card>
      </Reveal>

      <Reveal as="section" aria-label="Session" variant="up" className="flex flex-col gap-3">
        <Button variant="secondary" size="md" className="self-start" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Reveal>

      <Modal
        open={confirm !== null}
        onClose={() => {
          if (!busy) setConfirm(null);
        }}
        title={confirm === "history" ? "Clear your practice history?" : "Delete your account?"}
        description={
          confirm === "history"
            ? "Every session, transcript and scorecard will be removed. Your account, bookmarks and preferences stay."
            : "Your account, sessions, transcripts, scorecards and bookmarks will all be permanently removed. This cannot be undone."
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="md" onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" size="md" onClick={runConfirmed} disabled={busy}>
              {busy
                ? "Working…"
                : confirm === "history"
                  ? "Clear history"
                  : "Delete everything"}
            </Button>
          </>
        }
      >
        <p className="text-[0.875rem] leading-relaxed text-secondary">
          {confirm === "history"
            ? "You will keep your account and can start a fresh history immediately."
            : "If you only want a fresh start, clear your history instead."}
        </p>
      </Modal>
    </div>
  );
}
