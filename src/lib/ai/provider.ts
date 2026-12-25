/**
 * AI provider abstraction.
 *
 * Credentials are read from the server environment only and never reach the
 * browser. Two wire formats are supported:
 *
 *  - OpenAI-compatible chat completions (OpenAI, Groq, or any OPENAI_BASE_URL)
 *  - Anthropic Messages API
 *
 * When no key is configured `getProvider()` reports `kind: "none"` and the
 * application falls back to the labelled demo engine in `demo-engine.ts`.
 * Benchroom never presents demo output as a live model response.
 */

export type ProviderKind = "openai" | "groq" | "anthropic" | "none";

export interface ProviderInfo {
  kind: ProviderKind;
  model: string;
  /** Human readable label used in the UI badge. */
  label: string;
  configured: boolean;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionRequest {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  temperature?: number;
  maxTokens?: number;
  /** Ask the provider for a JSON object response. */
  json?: boolean;
  signal?: AbortSignal;
}

export interface CompletionResult {
  text: string;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number };
}

const OPENAI_DEFAULT = "gpt-4o-mini";
const GROQ_DEFAULT = "llama-3.3-70b-versatile";
const ANTHROPIC_DEFAULT = "claude-3-5-sonnet-latest";

function pick(explicit: string | undefined, fallback: string) {
  return explicit?.trim() || fallback;
}

export function getProvider(): ProviderInfo {
  const requested = (process.env.AI_PROVIDER ?? "auto").trim().toLowerCase();
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  const choose = (): ProviderKind => {
    if (requested === "openai" && hasOpenAI) return "openai";
    if (requested === "groq" && hasGroq) return "groq";
    if (requested === "anthropic" && hasAnthropic) return "anthropic";
    if (requested !== "auto") {
      // Explicit choice without credentials: report honestly rather than guess.
      if (requested === "openai" || requested === "groq" || requested === "anthropic") {
        return "none";
      }
    }
    if (hasOpenAI) return "openai";
    if (hasAnthropic) return "anthropic";
    if (hasGroq) return "groq";
    return "none";
  };

  const kind = choose();

  switch (kind) {
    case "openai":
      return {
        kind,
        model: pick(process.env.OPENAI_MODEL, OPENAI_DEFAULT),
        label: "OpenAI",
        configured: true,
      };
    case "groq":
      return {
        kind,
        model: pick(process.env.GROQ_MODEL, GROQ_DEFAULT),
        label: "Groq",
        configured: true,
      };
    case "anthropic":
      return {
        kind,
        model: pick(process.env.ANTHROPIC_MODEL, ANTHROPIC_DEFAULT),
        label: "Anthropic",
        configured: true,
      };
    default:
      return {
        kind: "none",
        model: "deterministic-demo-engine",
        label: "Demo mode",
        configured: false,
      };
  }
}

export interface ProviderStatus {
  kind: ProviderKind;
  label: string;
  model: string;
  /** What the courtroom will actually use right now. */
  engine: "live" | "demo";
  explanation: string;
}

export function describeProvider(): ProviderStatus {
  const p = getProvider();
  if (!p.configured) {
    return {
      kind: "none",
      label: p.label,
      model: p.model,
      engine: "demo",
      explanation:
        "No AI credential is configured, so Benchroom is running its deterministic demo engine. The engine is grounded in the same verified case material but it is not a language model and it says so on every screen.",
    };
  }
  return {
    kind: p.kind,
    label: p.label,
    model: p.model,
    engine: "live",
    explanation: `Requests are sent from the server to ${p.label} using ${p.model}. Retrieved case material is supplied with every turn so answers stay grounded in the verified corpus.`,
  };
}

const TIMEOUT_MS = 45_000;

async function timeoutSignal(external?: AbortSignal): Promise<AbortSignal> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  if (!external) return timeout;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([timeout, external]);
  return timeout;
}

async function callOpenAiCompatible(
  provider: ProviderInfo,
  req: CompletionRequest,
): Promise<CompletionResult> {
  const baseUrl =
    provider.kind === "groq"
      ? "https://api.groq.com/openai/v1"
      : process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1";

  const apiKey =
    provider.kind === "groq"
      ? process.env.GROQ_API_KEY!.trim()
      : process.env.OPENAI_API_KEY!.trim();

  const body: Record<string, unknown> = {
    model: provider.model,
    temperature: req.temperature ?? 0.4,
    max_tokens: req.maxTokens ?? 900,
    messages: [
      { role: "system", content: req.system },
      ...req.messages,
    ],
  };
  if (req.json) body.response_format = { type: "json_object" };

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: await timeoutSignal(req.signal),
    cache: "no-store",
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new ProviderError(
      `${provider.label} returned ${res.status}. ${summarise(detail)}`,
      res.status,
    );
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ProviderError(`${provider.label} returned an empty response.`, 502);

  return {
    text,
    model: provider.model,
    usage: {
      promptTokens: json.usage?.prompt_tokens,
      completionTokens: json.usage?.completion_tokens,
    },
  };
}

async function callAnthropic(
  provider: ProviderInfo,
  req: CompletionRequest,
): Promise<CompletionResult> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!.trim(),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: req.maxTokens ?? 900,
      temperature: req.temperature ?? 0.4,
      system: req.system,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    }),
    signal: await timeoutSignal(req.signal),
    cache: "no-store",
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new ProviderError(
      `${provider.label} returned ${res.status}. ${summarise(detail)}`,
      res.status,
    );
  }

  const json = (await res.json()) as {
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const text = (json.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("")
    .trim();
  if (!text) throw new ProviderError(`${provider.label} returned an empty response.`, 502);

  return {
    text,
    model: provider.model,
    usage: {
      promptTokens: json.usage?.input_tokens,
      completionTokens: json.usage?.output_tokens,
    },
  };
}

function summarise(raw: string): string {
  const trimmed = raw.slice(0, 400);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    /* not JSON */
  }
  return trimmed;
}

export class ProviderError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

/** Calls the configured provider. Throws if none is configured. */
export async function completeChat(req: CompletionRequest): Promise<CompletionResult> {
  const provider = getProvider();
  if (!provider.configured) {
    throw new ProviderError("No AI provider is configured.", 503);
  }
  return provider.kind === "anthropic"
    ? callAnthropic(provider, req)
    : callOpenAiCompatible(provider, req);
}

/** Extracts the first JSON object from a model response. */
export function parseJsonObject<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
