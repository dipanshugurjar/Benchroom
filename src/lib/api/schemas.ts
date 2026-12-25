import { z } from "zod";
import { AI_ROLES, DIFFICULTIES, PRACTICE_MODES, PRACTICE_ROLES } from "@/lib/types";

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
