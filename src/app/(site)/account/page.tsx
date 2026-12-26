import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentPublicUser } from "@/lib/auth/session";
import { listBookmarks, listMootSessions, listScorecards } from "@/lib/db/repo";
import { Eyebrow } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { AccountSettings } from "@/components/account/AccountSettings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account and data",
  description:
    "Manage your Benchroom account: profile, practice preferences, and control over your stored data.",
};

export default async function AccountPage() {
  const user = await getCurrentPublicUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent("/account")}`);

  const [sessions, scorecards, bookmarks] = await Promise.all([
    listMootSessions(user.id),
    listScorecards(user.id),
    listBookmarks(user.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <Reveal as="header" variant="up" className="flex flex-col gap-2">
        <Eyebrow>Account</Eyebrow>
        <h1 className="text-balance text-[1.8rem] font-semibold leading-[1.14] tracking-[-0.035em] text-primary sm:text-[2.1rem]">
          Account and data
        </h1>
        <p className="max-w-2xl text-[0.95rem] leading-relaxed text-secondary">
          Your profile, the defaults your sessions start from, and the controls over everything
          Benchroom stores for you.
        </p>
      </Reveal>

      <Reveal variant="up" delay={90} className="mt-10">
        <AccountSettings
          user={user}
          counts={{
            sessions: sessions.length,
            scorecards: scorecards.length,
            bookmarks: bookmarks.length,
          }}
        />
      </Reveal>
    </div>
  );
}
