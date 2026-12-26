import { z } from "zod";
import { AI_ROLES, DIFFICULTIES, LIVE_SIDES, PRACTICE_MODES, PRACTICE_ROLES } from "@/lib/types";

/** Request schemas shared by the courtroom, session and evaluation routes. */

export const turnConfigSchema = z.object({
  caseSlug: z.string().min(1, "A case is required."),
  userRole: z.enum(PRACTICE_ROLES),
  aiRole: z.enum(AI_ROLES),
  difficulty: z.enum(DIFFICULTIES),
  hideJudgment: z.boolean(),
  durationMinutes: z.number().int().min(0).max(240),
});

export const practiceConfigSchema = turnConfigSchema.extend({
  mode: z.enum(PRACTICE_MODES),
  cameraEnabled: z.boolean().optional(),
  recordingConsent: z.boolean().optional(),
});

export const turnSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  index: z.number().int(),
  speaker: z.string(),
  speakerLabel: z.string(),
  role: z.enum(["user", "assistant", "system"]),
  text: z.string(),
  createdAt: z.string(),
  mode: z.enum(["text", "voice", "system"]),
  citations: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
  uncertainty: z.string().optional(),
});

export const presentationSchema = z.object({
  paceWpm: z.number().nullable(),
  speakingSeconds: z.number(),
  longestPauseSeconds: z.number().nullable(),
  fillerWords: z.array(z.object({ word: z.string(), count: z.number() })),
  cameraFacingRatio: z.number().nullable(),
  cameraSamples: z.number(),
});

export type TurnPayload = z.infer<typeof turnSchema>;
export type PracticeConfigPayload = z.infer<typeof practiceConfigSchema>;

/** Schemas for the live 1v1 moot. */

export const liveTopicSchema = z
  .object({
    kind: z.enum(["case", "custom"]),
    caseSlug: z.string().optional(),
    custom: z.string().max(600).optional(),
    title: z.string().min(3, "Give the moot a title.").max(160),
  })
  .refine((t) => (t.kind === "case" ? Boolean(t.caseSlug) : Boolean(t.custom?.trim())), {
    message: "Choose a case or write a debate statement.",
  });

export const liveSeatSchema = z.object({
  participantId: z.string().min(1),
  secret: z.string().min(1),
});

export const liveCreateSchema = z.object({
  name: z.string().min(1, "Tell us your name.").max(60),
  side: z.enum(LIVE_SIDES),
  topic: liveTopicSchema,
  visibility: z.enum(["public", "private"]).optional(),
});

export const liveJoinSchema = z.object({
  name: z.string().min(1, "Tell us your name.").max(60),
  side: z.enum(LIVE_SIDES),
});

export const liveMessageSchema = liveSeatSchema.extend({
  text: z.string().min(1, "Say something first.").max(2000),
  kind: z.enum(["chat", "submission"]).optional(),
});

export const liveSelfSchema = liveSeatSchema.extend({
  micOn: z.boolean().optional(),
  cameraOn: z.boolean().optional(),
});

export const liveSignalSchema = liveSeatSchema.extend({
  toId: z.string().nullable(),
  kind: z.enum(["offer", "answer", "ice", "bye"]),
  payload: z.unknown(),
});
