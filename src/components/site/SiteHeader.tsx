"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { Button, ButtonLink } from "@/components/ui/primitives";
import {
  IconChart,
  IconChevronDown,
  IconClose,
  IconMonitor,
  IconMoon,
  IconSun,
  IconUser,
} from "@/components/ui/Icons";
import { useApp, type ThemeChoice } from "@/components/providers/AppProvider";
import { cn, initials } from "@/lib/utils";

const NAV = [
  { href: "/cases", label: "Case Library" },
  { href: "/practice", label: "Practice" },
  { href: "/live", label: "Live 1v1" },
  { href: "/dashboard", label: "Performance" },
];

const THEME_ORDER: { value: ThemeChoice; label: string; Icon: typeof IconSun }[] = [
  { value: "light", label: "Light", Icon: IconSun },
  { value: "dark", label: "Dark", Icon: IconMoon },
  { value: "system", label: "System", Icon: IconMonitor },
];

function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useApp();

  if (compact) {
    const current = THEME_ORDER.find((t) => t.value === theme) ?? THEME_ORDER[2];
    const next = THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length];
    return (
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Theme: ${current.label}. Switch to ${next.label}.`}
        title={`Theme: ${current.label}`}
        onClick={() => setTheme(next.value)}
      >
        <current.Icon className="size-[18px]" />
      </Button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className="inline-flex gap-0.5 rounded-full border border-hairline bg-[var(--surface-glass-subtle)] p-0.5"
    >
      {THEME_ORDER.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          onClick={() => setTheme(value)}
          className={cn(
            "grid size-7 place-items-center rounded-full transition-colors duration-200",
            theme === value
              ? "bg-[var(--surface-solid)] text-primary shadow-[var(--shadow-ambient)]"
              : "text-tertiary hover:text-secondary",
          )}
        >
          <Icon className="size-[15px]" />
        </button>
      ))}
    </div>
  );
}

function UserMenu() {
  const { user, signOut } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-full border border-hairline bg-[var(--surface-glass-subtle)] py-1 pl-1 pr-2.5 text-[0.82rem] font-medium text-primary transition-colors hover:border-hairline-strong"
      >
        <span className="grid size-7 place-items-center rounded-full bg-[var(--surface-sunken)] text-[0.68rem] font-semibold text-secondary">
          {initials(user.name) || <IconUser className="size-3.5" />}
        </span>
        <span className="hidden max-w-[8rem] truncate sm:inline">{user.name}</span>
        <IconChevronDown className="size-3.5 text-tertiary" />
      </button>

      {open ? (
        <div
          role="menu"
          className="glass-strong absolute right-0 top-[calc(100%+0.5rem)] z-50 w-60 animate-fade overflow-hidden rounded-xl p-1.5"
        >
          <div className="border-b border-hairline px-3 py-2.5">
            <p className="truncate text-[0.85rem] font-medium text-primary">{user.name}</p>
            <p className="truncate text-[0.75rem] text-tertiary">{user.email}</p>
          </div>
          <div className="flex flex-col py-1">
            <Link
              role="menuitem"
              href="/dashboard"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.85rem] text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary"
            >
              <IconChart className="size-4" /> Performance
            </Link>
            <Link
              role="menuitem"
              href="/account"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.85rem] text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary"
            >
              <IconUser className="size-4" /> Account and data
            </Link>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-hairline px-3 py-2.5">
            <span className="text-[0.75rem] text-tertiary">Theme</span>
            <ThemeToggle />
          </div>
          <div className="border-t border-hairline p-1.5">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-[0.85rem] text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary"
            >
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6 sm:pt-4">
      <div className="glass-strong mx-auto flex h-14 w-full max-w-6xl items-center gap-4 rounded-full px-4 sm:h-16 sm:px-5">
        <Link href="/" aria-label="Benchroom home" className="shrink-0">
            <Logo compact />
          </Link>

          <nav aria-label="Primary" className="ml-2 hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-2 text-[0.85rem] font-medium transition-colors duration-200",
                  isActive(item.href)
                    ? "bg-[var(--surface-sunken)] text-primary"
                    : "text-secondary hover:text-primary",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden md:block">
              <ThemeToggle />
            </div>
            {user ? (
              <UserMenu />
            ) : (
              <Link
                href="/signin"
                className="hidden rounded-full px-3.5 py-2 text-[0.85rem] font-medium text-secondary transition-colors hover:text-primary md:inline-flex"
              >
                Sign In
              </Link>
            )}
            <ButtonLink href={user ? "/practice" : "/signup"} size="sm" className="hidden sm:inline-flex">
              Start Mooting
            </ButtonLink>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? (
                <IconClose className="size-[18px]" />
              ) : (
                <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
                  <path
                    d="M4 7h16M4 12h16M4 17h16"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </Button>
          </div>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-nav"
          className="glass-strong animate-fade mx-auto mt-2 w-full max-w-6xl overflow-hidden rounded-3xl md:hidden"
        >
          <nav aria-label="Mobile" className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-3">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "rounded-xl px-3.5 py-2.5 text-[0.9rem] font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-[var(--surface-sunken)] text-primary"
                    : "text-secondary hover:text-primary",
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-hairline pt-3">
              <span className="text-[0.8rem] text-tertiary">Theme</span>
              <ThemeToggle />
            </div>
            <div className="mt-2 flex flex-col gap-2">
              {user ? (
                <Link
                  href="/account"
                  className="rounded-xl px-3.5 py-2.5 text-[0.9rem] font-medium text-secondary hover:text-primary"
                >
                  Account and data
                </Link>
              ) : (
                <ButtonLink href="/signin" variant="secondary" size="md" className="w-full">
                  Sign In
                </ButtonLink>
              )}
              <ButtonLink href={user ? "/practice" : "/signup"} size="md" className="w-full">
                Start Mooting
              </ButtonLink>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
