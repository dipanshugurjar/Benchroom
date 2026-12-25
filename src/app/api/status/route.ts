import { describeProvider } from "@/lib/ai/provider";
import { describeStorage } from "@/lib/db";
import { isGoogleConfigured, usingFallbackSecret } from "@/lib/auth/google";
import { corpusStats } from "@/lib/legal/retrieval";
import { ok } from "@/lib/api/http";

/**
 * Reports what the running instance is actually wired to. The interface uses
 * this to label live versus demo behaviour honestly, and to warn about
 * configuration that must be completed before production.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const provider = describeProvider();
  const storage = describeStorage();
  const stats = corpusStats();

  return ok({
    ai: {
      engine: provider.engine,
      label: provider.label,
      model: provider.model,
      explanation: provider.explanation,
    },
    voice: {
      // Browser speech synthesis and the Web Speech API are used directly, so
      // live voice needs no server-side credential. Streaming providers can be
      // added behind this same flag.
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
    corpus: stats,
  });
}
