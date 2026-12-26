import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider, type PlatformStatus } from "@/components/providers/AppProvider";
import { getCurrentPublicUser } from "@/lib/auth/session";
import { describeProvider } from "@/lib/ai/provider";
import { describeStorage } from "@/lib/db";
import { isGoogleConfigured, usingFallbackSecret } from "@/lib/auth/google";
import { corpusStats } from "@/lib/legal/retrieval";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Benchroom — Practice the art of argument.",
    template: "%s · Benchroom",
  },
  description:
    "Benchroom is a virtual moot court for Indian law students, lawyers and legal professionals. Argue landmark Indian judgments against an AI courtroom opponent and receive a detailed advocacy scorecard.",
  applicationName: "Benchroom",
  keywords: [
    "moot court",
    "Indian law",
    "Supreme Court of India",
    "advocacy practice",
    "law students",
  ],
  openGraph: {
    title: "Benchroom — Practice the art of argument.",
    description:
      "Argue landmark Indian judgments against an AI courtroom opponent and receive a detailed advocacy scorecard.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f7" },
    { media: "(prefers-color-scheme: dark)", color: "#08080a" },
  ],
};

const THEME_BOOTSTRAP = `(function(){try{var s=localStorage.getItem('benchroom-theme')||'system';var d=s==='dark'||(s==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',d?'dark':'light');}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentPublicUser();

  const provider = describeProvider();
  const storage = describeStorage();
  const status: PlatformStatus = {
    ai: {
      engine: provider.engine,
      label: provider.label,
      model: provider.model,
      explanation: provider.explanation,
    },
    voice: {
      engine: "browser",
      label: "On-device browser speech (Web Speech API)",
      supportsRecognition: true,
      supportsSynthesis: true,
    },
    storage: { driver: storage.driver, label: storage.label },
    auth: {
      google: isGoogleConfigured(),
      email: true,
      insecureSecret: usingFallbackSecret(),
    },
    corpus: corpusStats(),
  };

  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-dvh antialiased">
        <div className="court-backdrop" aria-hidden="true" />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-[var(--surface-solid)] focus:px-4 focus:py-2 focus:text-sm focus:text-primary"
        >
          Skip to content
        </a>
        <AppProvider initialUser={user} initialStatus={status}>
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
