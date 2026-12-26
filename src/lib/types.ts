/**
 * Benchroom domain types.
 *
 * Two families of content live here:
 *  1. Verified legal material — every field tracing back to a source URL that
 *     was actually retrieved. Anything derived rather than reported is labelled
 *     as such (see `DERIVED_CONTENT_NOTICE`).
 *  2. Session artefacts — transcripts, notes and scorecards produced by users.
 */

export const CASE_CATEGORIES = [
  "Constitutional Law",
  "Criminal Law",
  "Civil Law",
  "Contract Law",
  "Family Law",
  "Corporate Law",
  "Administrative Law",
  "Human Rights",
  "Intellectual Property Law",
  "Labour Law",
  "Environmental Law",
] as const;

export type CaseCategory = (typeof CASE_CATEGORIES)[number];

export const DIFFICULTIES = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Senior Counsel",
] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];

export const PRACTICE_ROLES = [
  "petitioner",
  "respondent",
  "prosecution",
  "defence",
] as const;

export type PracticeRole = (typeof PRACTICE_ROLES)[number];

export const AI_ROLES = [
  "opposing-counsel",
  "presiding-judge",
  "judicial-bench",
  "full-courtroom",
] as const;

export type AiRole = (typeof AI_ROLES)[number];

export const PRACTICE_MODES = ["text", "voice", "voice-camera"] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];

export const DURATION_OPTIONS = [5, 10, 15, 30, 0] as const;
export type DurationMinutes = (typeof DURATION_OPTIONS)[number];

export const ROLE_LABELS: Record<PracticeRole, string> = {
  petitioner: "Petitioner / Appellant",
  respondent: "Respondent",
  prosecution: "Counsel for Prosecution",
  defence: "Counsel for Defence",
};

export const AI_ROLE_LABELS: Record<AiRole, string> = {
  "opposing-counsel": "Opposing Counsel",
  "presiding-judge": "Presiding Judge",
  "judicial-bench": "Judicial Bench",
  "full-courtroom": "Full Courtroom Simulation",
};

export const MODE_LABELS: Record<PracticeMode, string> = {
  text: "Text Chat",
  voice: "Live Voice",
  "voice-camera": "Voice with Camera",
};

export type LegalSourceKind = "judgment" | "statute" | "database";

export interface LegalSource {
  label: string;
  url: string;
  kind: LegalSourceKind;
}

export interface CaseIssue {
  id: string;
  text: string;
  provisions: string[];
}

export interface CaseProvisions {
  label: string;
  note: string;
}

export interface CaseBench {
  strength: number;
  judges: string[];
  presiding?: string;
}

export interface CaseVerification {
  /** `verified` only where a source listed in `sources` was actually retrieved. */
  status: "verified" | "unverified";
  /** ISO date the sources were last retrieved and checked. */
  checkedOn: string;
  notes?: string;
}

export interface MootCase {
  slug: string;
  title: string;
  shortTitle: string;
  /** Primary citation as reported, e.g. "AIR 1973 SC 1461". */
  citation: string;
  citations: { air?: string; scr?: string; scc?: string; other?: string[] };
  /** Year of the judgment (not the year of reporting). */
  year: number;
  judgmentDate?: string;
  court: string;
  primaryCategory: CaseCategory;
  categories: CaseCategory[];
  difficulty: Difficulty;
  bench?: CaseBench;
  /** Short factual summary used on cards. */
  summary: string;
  materialFacts: string[];
  parties: { petitioner: string; respondent: string };
  proceduralPosture?: string;
  issues: CaseIssue[];
  provisions: CaseProvisions[];
  /**
   * Practice framing derived from the issues before the court. This is NOT the
   * reported submissions of counsel and is labelled as derived content in the UI.
   */
  argumentFraming: { petitioner: string[]; respondent: string[] };
  holding: string;
  reasoning: string[];
  outcome: string;
  significance: string;
  estimatedMinutes: number;
  /** Roles that make sense for this dispute. */
  roles: PracticeRole[];
  sources: LegalSource[];
  verification: CaseVerification;
  /** Default value of the "hide the judgment while practising" setting. */
  hideJudgmentByDefault: boolean;
  tags: string[];
}

export const DERIVED_CONTENT_NOTICE =
  "Labelled Practice framing: derived from the questions before the court for mooting purposes. It is not the reported submissions of counsel.";

export const SOURCE_NOTICE =
  "Legal content on Benchroom is transcribed from the sources listed on each case. No judicial quotation is reproduced unless the source was retrieved.";

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export interface MootSessionConfig {
  caseSlug: string;
  userRole: PracticeRole;
  aiRole: AiRole;
  difficulty: Difficulty;
  mode: PracticeMode;
  /** 0 means unlimited practice. */
  durationMinutes: number;
  hideJudgment: boolean;
  cameraEnabled: boolean;
  /** Audio/video is never recorded unless this is explicitly true. */
  recordingConsent: boolean;
}

/** Snapshot of the case at session creation, so history stays truthful. */
export interface CaseSnapshot {
  title: string;
  citation: string;
  year: number;
  issues: { id: string; text: string }[];
  verificationStatus: "verified" | "unverified";
}

export type SessionStatus = "active" | "completed" | "abandoned";

export type SpeakerKind =
  | "user"
  | "opposing-counsel"
  | "presiding-judge"
  | "judicial-bench"
  | "full-courtroom"
  | "system";

export interface Turn {
  id: string;
  sessionId: string;
  index: number;
  speaker: SpeakerKind;
  speakerLabel: string;
  role: "user" | "assistant" | "system";
  text: string;
  createdAt: string;
  mode: "text" | "voice" | "system";
  /** Only ever populated with sources that exist in the verified corpus. */
  citations: { label: string; url: string }[];
  /** Set when the engine could not verify an authority the user relied on. */
  uncertainty?: string;
}

export interface PresentationMetrics {
  /** Words per minute over user speaking time. */
  paceWpm: number | null;
  speakingSeconds: number;
  longestPauseSeconds: number | null;
  fillerWords: { word: string; count: number }[];
  /** Fraction of sampled camera frames in which a face was detected facing forward. */
  cameraFacingRatio: number | null;
  cameraSamples: number;
}

export interface MootSession {
  id: string;
  userId: string;
  config: MootSessionConfig;
  caseSnapshot: CaseSnapshot;
  status: SessionStatus;
  engine: "live" | "demo";
  providerLabel: string;
  startedAt: string;
  endedAt?: string;
  elapsedSeconds: number;
  /** Issue ids the engine judged as addressed during the session. */
  coveredIssueIds: string[];
  notes: string;
  presentation?: PresentationMetrics;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Evaluation                                                          */
/* ------------------------------------------------------------------ */

export const SCORING_CRITERIA = [
  { key: "legal-knowledge", label: "Legal Knowledge", max: 20 },
  { key: "legal-reasoning", label: "Legal Reasoning", max: 20 },
  { key: "application-of-facts", label: "Application of Facts", max: 15 },
  { key: "counterarguments", label: "Counterarguments", max: 15 },
  { key: "advocacy-clarity", label: "Advocacy and Clarity", max: 10 },
  { key: "structure", label: "Structure of Arguments", max: 10 },
  { key: "courtroom-communication", label: "Courtroom Communication", max: 5 },
  { key: "time-management", label: "Time Management", max: 5 },
] as const;

export type CriterionKey = (typeof SCORING_CRITERIA)[number]["key"];

export interface CriterionScore {
  key: CriterionKey;
  label: string;
  max: number;
  /** null means the criterion could not be evaluated from the session data. */
  score: number | null;
  evidence: { quote: string; turnIndex: number }[];
  comment: string;
}

export const SCORECARD_DISCLAIMER =
  "These scores are practice feedback produced by Benchroom. They are not official competition results, they carry no legal weight, and they are not a substitute for assessment by a coach or a moot court panel.";

export interface Scorecard {
  id: string;
  sessionId: string;
  userId: string;
  createdAt: string;
  overall: number;
  scoredMax: number;
  criteria: CriterionScore[];
  strongestArgument: { quote: string; turnIndex: number; reason: string } | null;
  weakestArgument: { quote: string; turnIndex: number; reason: string } | null;
  missedIssues: { issueId: string; text: string; note: string }[];
  incorrectReferences: {
    claim: string;
    turnIndex: number;
    note: string;
  }[];
  improvements: string[];
  suggestedCounterarguments: string[];
  strongerArgumentExample: { issueText: string; text: string } | null;
  unavailableCriteria: { key: CriterionKey; label: string; reason: string }[];
  methodology: string;
  engagement: {
    userTurns: number;
    userWords: number;
    speakingSeconds: number;
    coveredIssues: string[];
    totalIssues: number;
    durationSeconds: number;
  };
  presentation: PresentationMetrics | null;
  engine: "live" | "demo";
  engineLabel: string;
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash?: string;
  provider: "password" | "google";
  googleId?: string;
  createdAt: string;
  updatedAt: string;
  preferences: UserPreferences;
}

export interface UserPreferences {
  theme: "system" | "light" | "dark";
  hideJudgmentWhilePractising: boolean;
  defaultDifficulty: Difficulty;
  defaultMode: PracticeMode;
  defaultAiRole: AiRole;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "system",
  hideJudgmentWhilePractising: true,
  defaultDifficulty: "Intermediate",
  defaultMode: "text",
  defaultAiRole: "opposing-counsel",
};

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  provider: "password" | "google";
  createdAt: string;
  preferences: UserPreferences;
}

export interface Bookmark {
  id: string;
  userId: string;
  caseSlug: string;
  createdAt: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  userAgent?: string;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
}

/* ------------------------------------------------------------------ */
/* Live 1v1 moots                                                      */
/* ------------------------------------------------------------------ */

export const LIVE_SIDES = ["petitioner", "respondent"] as const;
export type LiveSide = (typeof LIVE_SIDES)[number];

export const LIVE_SIDE_LABELS: Record<LiveSide, string> = {
  petitioner: "Petitioner / Appellant",
  respondent: "Respondent",
};

export const LIVE_SIDE_SHORT: Record<LiveSide, string> = {
  petitioner: "Petitioner",
  respondent: "Respondent",
};

export type LiveTopicKind = "case" | "custom";

export interface LiveTopic {
  kind: LiveTopicKind;
  /** Present when kind is "case". */
  caseSlug?: string;
  /** The free-text statement debated when kind is "custom". */
  custom?: string;
  /** Title shown in the lobby and the room header. */
  title: string;
}

export interface LiveParticipant {
  id: string;
  /** Proves the holder owns this seat. Never sent to other clients. */
  secret: string;
  name: string;
  side: LiveSide;
  isHost: boolean;
  joinedAt: string;
  /** Last poll from this participant; drives the online indicator. */
  lastSeen: string;
  micOn: boolean;
  cameraOn: boolean;
}

/** A participant as seen by the other side — the secret is stripped. */
export interface PublicLiveParticipant {
  id: string;
  name: string;
  side: LiveSide;
  isHost: boolean;
  micOn: boolean;
  cameraOn: boolean;
  online: boolean;
}

export type LiveRoomStatus = "waiting" | "live" | "ended";
export type LiveRoomVisibility = "public" | "private";

export interface LiveRoom {
  id: string;
  topic: LiveTopic;
  status: LiveRoomStatus;
  visibility: LiveRoomVisibility;
  hostId: string;
  participants: LiveParticipant[];
  coveredIssueIds: string[];
  /** Set once the bench has delivered its ruling. */
  ruling?: string;
  engine: "live" | "demo";
  createdAt: string;
  updatedAt: string;
  endedAt?: string;
}

export type LiveMessageKind = "chat" | "submission" | "judge" | "system";

export interface LiveMessage {
  id: string;
  roomId: string;
  /** Monotonic per-room position, used as the polling cursor. */
  index: number;
  /** Participant id, or "bench" for the AI judge and "system" for notices. */
  authorId: string;
  authorLabel: string;
  side?: LiveSide;
  role: "user" | "assistant" | "system";
  kind: LiveMessageKind;
  text: string;
  createdAt: string;
}

export interface PublicLiveRoom {
  id: string;
  topic: LiveTopic;
  status: LiveRoomStatus;
  visibility: LiveRoomVisibility;
  hostId: string;
  participants: PublicLiveParticipant[];
  /** Sides still free to claim. */
  openSeats: LiveSide[];
  engine: "live" | "demo";
  createdAt: string;
  updatedAt: string;
  endedAt?: string;
  ruling?: string;
}

/** Credentials handed to a client when it takes a seat. */
export interface LiveSeat {
  participantId: string;
  secret: string;
}

/** A WebRTC signalling message relayed between the two peers. */
export interface LiveSignal {
  seq: number;
  roomId: string;
  fromId: string;
  /** Null when the signal is for the whole room. */
  toId: string | null;
  kind: "offer" | "answer" | "ice" | "bye";
  payload: unknown;
  createdAt: string;
}
