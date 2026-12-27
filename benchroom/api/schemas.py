"""Request schemas shared by the courtroom, session and evaluation routes.

Mirrors `src/lib/api/schemas.ts` using Pydantic v2.
"""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, model_validator

from ..domain import (
    AI_ROLES,
    DIFFICULTIES,
    LIVE_SIDES,
    PRACTICE_MODES,
    PRACTICE_ROLES,
)

Role = Literal["petitioner", "respondent", "prosecution", "defence"]
AiRole = Literal["opposing-counsel", "presiding-judge", "judicial-bench", "full-courtroom"]
Difficulty = Literal["Beginner", "Intermediate", "Advanced", "Senior Counsel"]
Mode = Literal["text", "voice", "voice-camera"]
TurnMode = Literal["text", "voice", "system"]
Side = Literal["petitioner", "respondent"]


class TurnConfig(BaseModel):
    caseSlug: str = Field(min_length=1)
    userRole: Role
    aiRole: AiRole
    difficulty: Difficulty
    hideJudgment: bool
    durationMinutes: int = Field(ge=0, le=240)


class PracticeConfig(TurnConfig):
    mode: Mode
    cameraEnabled: Optional[bool] = None
    recordingConsent: Optional[bool] = None


class Citation(BaseModel):
    label: str
    url: str


class TurnPayload(BaseModel):
    id: str
    sessionId: str
    index: int
    speaker: str
    speakerLabel: str
    role: Literal["user", "assistant", "system"]
    text: str
    createdAt: str
    mode: TurnMode
    citations: list[Citation] = Field(default_factory=list)
    uncertainty: Optional[str] = None


class LiveTopic(BaseModel):
    kind: Literal["case", "custom"]
    caseSlug: Optional[str] = None
    custom: Optional[str] = Field(default=None, max_length=600)
    title: str = Field(min_length=3, max_length=160)

    @model_validator(mode="after")
    def _check(self) -> "LiveTopic":
        if self.kind == "case" and not self.caseSlug:
            raise ValueError("Choose a case or write a debate statement.")
        if self.kind == "custom" and not (self.custom or "").strip():
            raise ValueError("Choose a case or write a debate statement.")
        return self


class LiveSeat(BaseModel):
    participantId: str = Field(min_length=1)
    secret: str = Field(min_length=1)


class LiveCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    side: Side
    topic: LiveTopic
    visibility: Optional[Literal["public", "private"]] = None


class LiveJoin(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    side: Side


class LiveMessage(LiveSeat):
    text: str = Field(min_length=1, max_length=2000)
    kind: Optional[Literal["chat", "submission"]] = None


class LiveSelf(LiveSeat):
    micOn: Optional[bool] = None
    cameraOn: Optional[bool] = None


class LiveSignal(LiveSeat):
    toId: Optional[str] = None
    kind: Literal["offer", "answer", "ice", "bye", "renegotiate"]
    payload: Any = None


# --------------------------------------------------------------------------
# Auth / account
# --------------------------------------------------------------------------


class SignUpRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    name: str = Field(default="", max_length=80)
    password: str = Field(min_length=1, max_length=200)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class ResetRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)


class ResetConfirm(BaseModel):
    token: str = Field(min_length=1)
    password: str = Field(min_length=1, max_length=200)


class PreferencesPatch(BaseModel):
    theme: Optional[Literal["system", "light", "dark"]] = None
    hideJudgmentWhilePractising: Optional[bool] = None
    defaultDifficulty: Optional[Difficulty] = None
    defaultMode: Optional[Mode] = None
    defaultAiRole: Optional[AiRole] = None


class UpdateAccount(BaseModel):
    name: Optional[str] = Field(default=None, max_length=80)
    currentPassword: Optional[str] = None
    newPassword: Optional[str] = Field(default=None, max_length=200)
    preferences: Optional[PreferencesPatch] = None


class FillerWord(BaseModel):
    word: str
    count: int


class PresentationMetrics(BaseModel):
    paceWpm: Optional[float] = None
    speakingSeconds: float = 0
    longestPauseSeconds: Optional[float] = None
    fillerWords: list[FillerWord] = Field(default_factory=list)
    cameraFacingRatio: Optional[float] = None
    cameraSamples: int = 0


class TurnRequest(BaseModel):
    sessionId: Optional[str] = None
    userText: str = Field(min_length=1, max_length=8000)
    mode: Literal["text", "voice"] = "text"
    config: Optional[PracticeConfig] = None
    history: Optional[list[TurnPayload]] = Field(default=None, max_length=400)
    coveredIssueIds: Optional[list[str]] = None


class EvaluateRequest(BaseModel):
    sessionId: Optional[str] = None
    elapsedSeconds: float = Field(default=0, ge=0, le=60 * 60 * 12)
    notes: Optional[str] = Field(default=None, max_length=20000)
    presentation: Optional[PresentationMetrics] = None
    config: Optional[PracticeConfig] = None
    transcript: Optional[list[TurnPayload]] = Field(default=None, max_length=600)


class SessionPatch(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=20000)
    elapsedSeconds: Optional[float] = Field(default=None, ge=0, le=60 * 60 * 12)
    status: Optional[Literal["active", "completed", "abandoned"]] = None
    presentation: Optional[PresentationMetrics] = None


__all__ = [
    "AI_ROLES",
    "DIFFICULTIES",
    "LIVE_SIDES",
    "PRACTICE_MODES",
    "PRACTICE_ROLES",
    "AiRole",
    "Citation",
    "Difficulty",
    "EvaluateRequest",
    "FillerWord",
    "LiveCreate",
    "LiveJoin",
    "LiveMessage",
    "LiveSeat",
    "LiveSelf",
    "LiveSignal",
    "LiveTopic",
    "LoginRequest",
    "Mode",
    "PracticeConfig",
    "PreferencesPatch",
    "PresentationMetrics",
    "ResetConfirm",
    "ResetRequest",
    "Role",
    "SessionPatch",
    "Side",
    "SignUpRequest",
    "TurnConfig",
    "TurnMode",
    "TurnPayload",
    "TurnRequest",
    "UpdateAccount",
]
