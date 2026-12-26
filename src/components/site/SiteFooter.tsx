import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

const COLUMNS = [
  {
    title: "Practice",
    links: [
      { href: "/cases", label: "Case Library" },
      { href: "/practice", label: "Start a moot" },
      { href: "/dashboard", label: "Performance" },
    ],
  },
  {
    title: "Your data",
    links: [
      { href: "/account", label: "Account settings" },
      { href: "/privacy", label: "Privacy and recording" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/signin", label: "Sign in" },
      { href: "/signup", label: "Create an account" },
      { href: "/reset", label: "Reset password" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-hairline bg-[var(--surface-glass-subtle)] backdrop-blur-xl">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div className="flex flex-col gap-4">
            <Logo showTagline />
            <p className="max-w-sm text-[0.85rem] leading-relaxed text-secondary">
              A virtual moot court for Indian law. Argue landmark judgments against an AI
              courtroom opponent and review a grounded advocacy scorecard.
            </p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title} className="flex flex-col gap-3">
              <h2 className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-tertiary">
                {column.title}
              </h2>
              <ul className="flex flex-col gap-2">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="linger-underline inline-block text-[0.85rem] text-secondary transition-colors hover:text-primary"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-hairline pt-6 text-[0.78rem] leading-relaxed text-tertiary">
          <p>
            Case material is transcribed from the sources listed on each case. Benchroom does not
            reproduce judicial quotations unless the source was retrieved, and it never invents
            citations, provisions or judgments.
          </p>
          <p>
            Scores are practice feedback produced by Benchroom. They are not official competition
            results and carry no legal weight. Microphone audio and camera video are never recorded
            or stored.
          </p>
          <p>
            Benchroom is founded by{" "}
            <span className="font-medium text-secondary">Dipanshu Gurjar</span> — Founder &amp; CEO,
            built for the youth and for the upcoming lawyers to practise.
          </p>
          <p className="text-tertiary">
            © {new Date().getFullYear()} Benchroom. Built for Indian law students, advocates and
            legal professionals.
          </p>
        </div>
      </div>
    </footer>
  );
}
