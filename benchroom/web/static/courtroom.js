/* Benchroom — the running courtroom.
 *
 * Ports the behaviour that used to live in two React units:
 *   - `src/components/courtroom/CourtroomShell.tsx` — the session shell: turns
 *     against /api/courtroom/turn, the covered-issues panel, the timer, the
 *     finish → evaluate → handoff flow, drawers, the transcript modal, notes.
 *   - `src/lib/hooks/useCourtroomVoice.ts` — browser speech: continuous
 *     recognition with a ~1.2s silence window that ends the practitioner's turn,
 *     sentence-by-sentence synthesis for the bench, and an on-device waveform.
 *
 * The page renders fully on the server; this file only drives a live session and
 * degrades gracefully when a browser API (or JavaScript) is missing.
 */
(function () {
  "use strict";

  var SILENCE_WINDOW_MS = 1200;
  /* A touch above the browser default, which reads as sluggish. */
  var DEFAULT_SPEECH_RATE = 1.15;

  /* Playback pace choices, mirroring the React constant. */
  var SPEECH_SPEEDS = { calm: 1.05, natural: 1.2, brisk: 1.35 };

  var FILLER_WORDS = [
    "um",
    "uh",
    "erm",
    "hmm",
    "basically",
    "actually",
    "you know",
    "i mean",
    "sort of",
    "kind of",
  ];

  var BAR_COUNT = 32;

  /* Voice tiers — the best-sounding system voices are the downloadable
     Enhanced/Premium (macOS), Neural/Natural (Windows/Chrome) and Google
     voices; the "compact" variants are demoted whenever a richer voice exists. */
  var TOP_QUALITY_VOICE = /premium|enhanced|neural|natural|siri/i;
  var GOOD_VOICE =
    /google|samantha|daniel|karen|moira|tessa|serena|rishi|veena|lekha|heera|ravi|ava|allison|tom|nicky|aaron|joanna|matthew|aria|jenny|guy|libby|sonia|ryan/i;
  var DISCOURAGED_VOICE =
    /espeak|robot|albert|fred|zarvox|bells|boing|bubbles|cellos|jester|junior|organ|superstar|trinoids|whisper|wobble|bahh|good news|bad news|kathy|ralph|hysterical|bruce|agnes|princess|deranged/i;
  var COMPACT_VOICE = /compact|eloquence/i;

  /* Guest handoff keys — these must match `benchroom/session/handoff.py`. */
  var GUEST_SCORECARD_KEY = "benchroom:guest-scorecard";
  var GUEST_TRANSCRIPT_KEY = "benchroom:guest-transcript";
  var GUEST_META_KEY = "benchroom:guest-meta";

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function readState(id) {
    var node = document.getElementById(id);
    if (!node) return null;
    try {
      return JSON.parse(node.textContent || "{}");
    } catch (e) {
      return null;
    }
  }

  function countWords(text) {
    var parts = String(text).split(/\s+/);
    var n = 0;
    for (var i = 0; i < parts.length; i++) if (parts[i]) n += 1;
    return n;
  }

  function pluralise(n, singular) {
    return n + " " + (n === 1 ? singular : singular + "s");
  }

  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    var pad = function (n) {
      return (n < 10 ? "0" : "") + n;
    };
    if (h > 0) return h + ":" + pad(m) + ":" + pad(sec);
    return pad(m) + ":" + pad(sec);
  }

  function timeOf(iso) {
    return typeof iso === "string" && iso.length >= 16 ? iso.slice(11, 16) : "";
  }

  function prefersReduced() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /* ------------------------------------------------------------------ */
  /* Prosody — a paragraph the way a person would say it                 */
  /* ------------------------------------------------------------------ */

  function splitForSpeech(text) {
    var clean = String(text).replace(/\s+/g, " ").trim();
    if (!clean) return [];

    var sentences = [];
    var start = 0;
    for (var i = 0; i < clean.length; i += 1) {
      var ch = clean[i];
      if (ch !== "." && ch !== "!" && ch !== "?" && ch !== "\u2026") continue;
      var next = clean[i + 1];
      if (next !== undefined && next !== " ") continue;
      var piece = clean.slice(start, i + 1).trim();
      if (piece) sentences.push(piece);
      start = i + 1;
    }
    var tail = clean.slice(start).trim();
    if (tail) sentences.push(tail);

    var source = sentences.length ? sentences : [clean];
    var segments = [];
    for (var s = 0; s < source.length; s += 1) {
      var sentence = source[s];
      if (sentence.length <= 110) {
        segments.push(sentence);
        continue;
      }
      var clauses = sentence.split(/(?<=[,;:]\s)|(?<=—\s)|(?<=–\s)/);
      var current = "";
      for (var c = 0; c < clauses.length; c += 1) {
        var clause = clauses[c];
        if (current && (current + " " + clause).trim().length > 110) {
          segments.push(current.trim());
          current = clause;
        } else {
          current = current + " " + clause;
        }
      }
      if (current.trim()) segments.push(current.trim());
    }
    return segments;
  }

  function prosodyFor(segment, index, total, baseRate) {
    var isQuestion = /\?\s*$/.test(segment);
    var isExclamation = /!\s*$/.test(segment);
    var hasEmphasis =
      /\b(never|must|only|cannot|no|not|however|nevertheless|indeed|surely|fatal|fails?|entirely)\b/i.test(
        segment
      );

    var rate = baseRate;
    var pitch = 1;

    if (isQuestion) pitch = 1.08;
    if (isExclamation) {
      pitch = 1.1;
      rate = baseRate * 1.05;
    }
    if (hasEmphasis) {
      pitch -= 0.03;
      rate *= 0.98;
    }
    if (index === total - 1 && total > 1) rate *= 0.97;
    pitch += ((index % 3) - 1) * 0.02;

    var commaBreaks = (segment.match(/[,;:—–]/g) || []).length;
    var pauseAfterMs =
      (isQuestion ? 320 : isExclamation ? 280 : 230) + Math.min(commaBreaks, 3) * 35;

    return {
      text: segment,
      rate: clamp(rate, 0.7, 1.6),
      pitch: clamp(pitch, 0.6, 1.6),
      pauseAfterMs: pauseAfterMs,
    };
  }

  function scoreVoice(voice) {
    var lang = String(voice.lang || "").toLowerCase();
    var name = String(voice.name || "").toLowerCase();
    var score = 0;
    if (lang.indexOf("en-in") === 0) score += 46;
    else if (lang.indexOf("en-gb") === 0) score += 44;
    else if (lang.indexOf("en-au") === 0) score += 42;
    else if (lang.indexOf("en") === 0) score += 38;
    if (TOP_QUALITY_VOICE.test(name)) score += 60;
    if (GOOD_VOICE.test(name)) score += 22;
    if (COMPACT_VOICE.test(name)) score -= 45;
    if (DISCOURAGED_VOICE.test(name)) score -= 60;
    if (!voice.localService) score += 4;
    if (voice.default) score += 2;
    return score;
  }

  function pickBestVoice(voices) {
    var best = null;
    var bestScore = -Infinity;
    for (var i = 0; i < voices.length; i += 1) {
      var score = scoreVoice(voices[i]);
      if (score > bestScore) {
        bestScore = score;
        best = voices[i];
      }
    }
    return best;
  }

  function recognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  /* ------------------------------------------------------------------ */
  /* Initialise                                                          */
  /* ------------------------------------------------------------------ */

  function boot() {
    var root = qs("[data-courtroom-root]");
    if (!root) return;

    var state = readState("courtroom-state") || {};
    var config = state.config || {};
    var caseData = state.caseData || {};
    var icons = state.icons || {};
    var aiRoleLabels = state.aiRoleLabels || {};

    var isPersisted = state.variant === "persisted";
    var sessionId = state.sessionId || null;
    var isVoice = config.mode !== "text";
    var wantsCamera = config.mode === "voice-camera";
    var limitSeconds = config.durationMinutes > 0 ? config.durationMinutes * 60 : 0;

    var voiceSupportedFlag = Boolean(recognitionCtor());
    var cameraSupportedFlag = Boolean(
      navigator.mediaDevices && navigator.mediaDevices.getUserMedia
    );

    /* Mutable session state. */
    var stateApp = {
      turns: Array.isArray(state.initialTurns) ? state.initialTurns.slice() : [],
      covered: Array.isArray(state.initialCovered) ? state.initialCovered.slice() : [],
      running: false,
      paused: false,
      ended: false,
      muted: false,
      busy: false,
      ending: false,
      elapsed: 0,
      cameraSeconds: 0,
      notes: "",
      input: "",
      notice: state.notice || null,
      error: null,
      voiceError: null,
      voiceUnsupported: false,
      cameraUnsupported: false,
      transcriptOpen: false,
      briefOpen: false,
      drawer: null,
      view: null,
      cameraOn: Boolean(wantsCamera && config.cameraEnabled),
      speechSpeed: "natural",
      voices: [],
    };

    var endingRef = false;
    var autoStartedRef = false;

    var stats = { seconds: 0, words: 0, longestPause: 0 };

    var voice = {
      listening: false,
      speaking: false,
      hasSpoken: false,
      interim: "",
      level: 0,
    };

    /* ------------------------------------------------------------------ */
    /* DOM references                                                      */
    /* ------------------------------------------------------------------ */

    var speakerDot = qs("[data-speaker-dot]", root);
    var speakerLabel = qs("[data-speaker-label]", root);
    var interruptBtn = qs("[data-interrupt]", root);
    var welcomeEl = qs("[data-welcome]", root);
    var startBtns = qsa("[data-start]", root);
    var conversationScroll = qs("[data-conversation-scroll]", root);
    var conversationInner = qs("[data-conversation-inner]", root);
    var conversationList = qs("[data-conversation-list]", root);
    var busyEl = qs("[data-busy]", root);
    var interimEl = qs("[data-interim]", root);
    var interimText = qs("[data-interim-text]", root);

    var demoNotice = qs("[data-demo-notice]", root);
    var demoNoticeText = qs("[data-demo-notice-text]", root);
    var fallbackBadge = qs("[data-fallback-badge]", root);
    var errorBanner = qs("[data-error-banner]", root);
    var errorText = qs("[data-error-text]", root);
    var voiceErrorBanner = qs("[data-voice-error-banner]", root);
    var voiceErrorText = qs("[data-voice-error-text]", root);
    var voiceUnsupportedEl = qs("[data-voice-unsupported]", root);
    var cameraUnsupportedEl = qs("[data-camera-unsupported]", root);

    var voiceRow = qs("[data-voice-row]", root);
    var muteBtn = qs("[data-mute]", root);
    var waveformEl = qs("[data-waveform]", root);
    var voiceStatusEl = qs("[data-voice-status]", root);
    var replayBtn = qs("[data-replay]", root);
    var cameraToggleBtn = qs("[data-camera-toggle]", root);
    var inputEl = qs("#courtroom-input", root);
    var sendBtn = qs("[data-send]", root);

    var timerEl = qs("[data-timer]", root);
    var timerProgress = qs("[data-timer-progress]", root);
    var statusLineEl = qs("[data-status-line]", root);
    var toggleRunBtn = qs("[data-toggle-run]", root);
    var runLabel = qs("[data-run-label]", root);
    var muteControl = qs("[data-mute-control]", root);
    var muteLabel = qs("[data-mute-label]", root);
    var cameraControl = qs("[data-camera-control]", root);
    var cameraLabel = qs("[data-camera-label]", root);
    var viewTranscriptBtn = qs("[data-view-transcript]", root);
    var takeNotesBtn = qs("[data-take-notes]", root);
    var endBtn = qs("[data-end]", root);
    var endLabel = qs("[data-end-label]", root);

    var voiceBlock = qs("[data-voice-block]", root);
    var speedGroup = qs("[data-speed-group]", root);
    var voiceSelectWrap = qs("[data-voice-select-wrap]", root);
    var voiceSelect = qs("[data-voice-select]", root);
    var selfviewBlock = qs("[data-selfview-block]", root);
    var cameraClock = qs("[data-camera-clock]", root);
    var cameraVideo = qs("[data-camera-video]", root);

    var coveredCount = qs("[data-covered-count]", root);
    var coveredProgress = qs("[data-covered-progress]", root);
    var coveredList = qs("[data-covered-list]", root);
    var coveredEmpty = qs("[data-covered-empty]", root);
    var notesEl = qs("#argument-notes", root);

    var transcriptModal = qs("[data-transcript-modal]", root);
    var transcriptBody = qs("[data-transcript-body]", root);
    var modalBackdrop = qs("[data-modal-backdrop]", root);
    var modalClose = qs("[data-modal-close]", root);

    var briefModal = qs("[data-brief-modal]", root);
    var briefBackdrop = qs("[data-brief-backdrop]", root);
    var briefOpenBtn = qs("[data-brief-open]", root);
    var briefCloseBtns = qsa("[data-brief-close]", root);

    /* Courtroom stage — labelled benches, a panel per bench, floating cards. */
    var stageView = qs("[data-stage-view]", root);
    var viewBtns = qsa("[data-view-btn]", root);
    var stageWelcome = qs("[data-stage-welcome]", root);
    var stagePanels = {
      bench: qs('[data-panel-list="bench"]', root),
      left: qs('[data-panel-list="left"]', root),
      right: qs('[data-panel-list="right"]', root),
    };
    var stageMetas = {
      bench: qs('[data-panel-meta="bench"]', root),
      left: qs('[data-panel-meta="left"]', root),
      right: qs('[data-panel-meta="right"]', root),
    };
    var stageCards = {
      bench: qs('[data-card="bench"]', root),
      left: qs('[data-card="left"]', root),
      right: qs('[data-card="right"]', root),
    };

    /* ------------------------------------------------------------------ */
    /* Small display toggles                                               */
    /* ------------------------------------------------------------------ */

    /* Inline display avoids Tailwind class-order conflicts (e.g. a node with
       both `flex` and `hidden`). None of these nodes carry responsive display
       classes, so an inline value is safe. */
    function showBlock(node, on) {
      if (node) node.style.display = on ? "" : "none";
    }
    function showFlex(node, on) {
      if (node) node.style.display = on ? "flex" : "none";
    }
    function showInlineFlex(node, on) {
      if (node) node.style.display = on ? "inline-flex" : "none";
    }

    /* ------------------------------------------------------------------ */
    /* Turn rendering — mirrors ConversationList.tsx                       */
    /* ------------------------------------------------------------------ */

    function turnHtml(turn) {
      var isUser = turn.role === "user";
      var isSystem = turn.role === "system";
      var icon = isUser ? icons.user || "" : icons.gavel || "";
      var time = timeOf(turn.createdAt);

      var iconCls = isUser
        ? "border-hairline bg-[var(--surface-sunken)] text-secondary"
        : "border-[color-mix(in_oklab,var(--accent)_32%,transparent)] bg-[var(--accent-soft)] text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))]";

      var bubbleCls = isUser
        ? "border-transparent bg-[var(--text-primary)] text-[var(--text-inverse)] rounded-tr-md"
        : isSystem
          ? "border-hairline bg-[var(--surface-glass-subtle)] text-secondary rounded-tl-md"
          : "border-hairline bg-[var(--surface-glass)] text-primary rounded-tl-md";

      var modeLine =
        turn.mode !== "system"
          ? '<span class="text-tertiary">' + (turn.mode === "voice" ? "spoken" : "typed") + "</span>"
          : "";

      var citations =
        turn.citations && turn.citations.length
          ? '<ul class="flex flex-wrap gap-x-3 gap-y-1' +
            (isUser ? " justify-end" : "") +
            '">' +
            turn.citations
              .map(function (c) {
                return (
                  "<li><a href=\"" +
                  esc(c.url) +
                  '" target="_blank" rel="noopener noreferrer" class="text-[0.72rem] text-tertiary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-secondary">' +
                  esc(c.label) +
                  "</a></li>"
                );
              })
              .join("") +
            "</ul>"
          : "";

      var uncertainty = turn.uncertainty
        ? '<p class="max-w-[46rem] text-[0.75rem] italic text-tertiary' +
          (isUser ? " text-right" : "") +
          '">' +
          esc(turn.uncertainty) +
          "</p>"
        : "";

      return (
        '<article class="flex gap-3' +
        (isUser ? " flex-row-reverse" : "") +
        '" aria-label="' +
        esc(turn.speakerLabel) +
        ", " +
        esc(time) +
        '">' +
        '<span class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border ' +
        iconCls +
        '" aria-hidden="true">' +
        icon +
        "</span>" +
        '<div class="flex min-w-0 max-w-[46rem] flex-col gap-1.5' +
        (isUser ? " items-end" : "") +
        '">' +
        '<div class="flex items-center gap-2 text-[0.72rem]' +
        (isUser ? " flex-row-reverse" : "") +
        '">' +
        '<span class="font-medium text-secondary">' +
        esc(turn.speakerLabel) +
        "</span>" +
        modeLine +
        '<span class="text-tertiary">' +
        esc(time) +
        "</span>" +
        "</div>" +
        '<div class="rounded-2xl border px-4 py-3 text-[0.9rem] leading-relaxed ' +
        bubbleCls +
        '">' +
        '<p class="whitespace-pre-wrap text-pretty">' +
        esc(turn.text) +
        "</p>" +
        "</div>" +
        citations +
        uncertainty +
        "</div>" +
        "</article>"
      );
    }

    function turnsHtml() {
      var html = "";
      for (var i = 0; i < stateApp.turns.length; i++) html += turnHtml(stateApp.turns[i]);
      return html;
    }

    function turnsSignature() {
      return stateApp.turns.length + ":" + (stateApp.turns.length ? stateApp.turns[stateApp.turns.length - 1].id : "");
    }

    var lastTurnsSig = "";

    function renderTurns() {
      if (!conversationList) return;
      var sig = turnsSignature();
      if (sig === lastTurnsSig) return;
      lastTurnsSig = sig;
      conversationList.innerHTML = turnsHtml();
      return true;
    }

    function renderTranscriptBody() {
      if (!transcriptBody) return;
      if (!stateApp.turns.length) {
        transcriptBody.innerHTML =
          '<p class="py-6 text-center text-[0.85rem] text-tertiary">Nothing has been said yet.</p>';
        return;
      }
      transcriptBody.innerHTML = '<div class="flex flex-col gap-4">' + turnsHtml() + "</div>";
    }

    /* ------------------------------------------------------------------ */
    /* Covered issues                                                      */
    /* ------------------------------------------------------------------ */

    function coveredHtml() {
      var set = {};
      for (var i = 0; i < stateApp.covered.length; i++) set[stateApp.covered[i]] = true;
      var issues = caseData.issues || [];
      var out = "";
      for (var j = 0; j < issues.length; j++) {
        if (!set[issues[j].id]) continue;
        out +=
          '<li class="flex gap-2 text-[0.8rem] leading-relaxed text-secondary">' +
          (icons.check || "") +
          "<span>" +
          esc(issues[j].text) +
          "</span>" +
          "</li>";
      }
      return out;
    }

    var lastCoveredSig = "";

    function renderCovered() {
      var issues = caseData.issues || [];
      var total = issues.length;
      if (coveredCount) coveredCount.textContent = stateApp.covered.length + "/" + total;
      if (coveredProgress) {
        var pct = total > 0 ? Math.min(100, (stateApp.covered.length / total) * 100) : 0;
        coveredProgress.style.width = pct + "%";
      }

      var sig = stateApp.covered.join(",");
      if (sig !== lastCoveredSig && coveredList) {
        lastCoveredSig = sig;
        coveredList.innerHTML = coveredHtml();
      }

      var has = stateApp.covered.length > 0;
      showFlex(coveredList, has);
      showBlock(coveredEmpty, !has);
    }

    /* ------------------------------------------------------------------ */
    /* The courtroom stage — benches, panels and floating cards            */
    /* ------------------------------------------------------------------ */

    /* Each turn is filed against one of three benches: the judicial bench,
       the practitioner's own table (left) and the other side (right). The
       practitioner's turns always belong to the left; an assistant turn
       belongs to the bench or the opposing table depending on who spoke. */
    function groupForTurn(turn) {
      if (turn.role === "user") return "left";
      return turn.speaker === "opposing-counsel" ? "right" : "bench";
    }

    /* A full-courtroom turn carries two voices in one string, each opened by
       its own label ("The Bench:", "Opposing counsel:"). Split it so every
       voice files into the bench that actually said it. */
    function splitPersonae(text) {
      var re = /(The Bench|Opposing counsel)\s*:/gi;
      var marks = [];
      var m;
      while ((m = re.exec(text)) !== null) {
        marks.push({ at: m.index, end: re.lastIndex, label: m[1] });
      }
      if (!marks.length) return null;
      var parts = [];
      for (var i = 0; i < marks.length; i += 1) {
        var start = marks[i].end;
        var stop = i + 1 < marks.length ? marks[i + 1].at : text.length;
        var body = text.slice(start, stop).trim();
        if (!body) continue;
        var label = marks[i].label.trim();
        parts.push({
          group: /^the bench$/i.test(label) ? "bench" : "right",
          label: label,
          text: body,
        });
      }
      return parts.length ? parts : null;
    }

    function isMultiVoice(turn) {
      if (turn.role === "user") return false;
      if (turn.speaker === "full-courtroom") return true;
      return /(^|\n)\s*(The Bench|Opposing counsel)\s*:/i.test(turn.text || "");
    }

    /* Every utterance that belongs to one bench, oldest first. */
    function entriesFor(group) {
      var out = [];
      for (var i = 0; i < stateApp.turns.length; i += 1) {
        var turn = stateApp.turns[i];
        if (isMultiVoice(turn)) {
          var parts = splitPersonae(turn.text || "");
          if (parts) {
            for (var p = 0; p < parts.length; p += 1) {
              if (parts[p].group !== group) continue;
              out.push({
                name: parts[p].label,
                time: timeOf(turn.createdAt),
                text: parts[p].text,
                isUser: false,
              });
            }
            continue;
          }
        }
        if (groupForTurn(turn) !== group) continue;
        out.push({
          name: turn.speakerLabel || "",
          time: timeOf(turn.createdAt),
          text: turn.text || "",
          isUser: turn.role === "user",
        });
      }
      return out;
    }

    var EMPTY_PANEL = {
      bench: "The bench has not spoken yet.",
      left: "Your submissions will appear here as you make them.",
      right: "The other side has not spoken yet.",
    };

    /* Captured before the first render so the meta line can fall back to the
       label the server painted. */
    var metaDefaults = {
      bench: stageMetas.bench ? stageMetas.bench.textContent : "",
      left: stageMetas.left ? stageMetas.left.textContent : "",
      right: stageMetas.right ? stageMetas.right.textContent : "",
    };

    function panelHtml(entries, group) {
      if (!entries.length) {
        return '<p class="court-panel-empty">' + esc(EMPTY_PANEL[group]) + "</p>";
      }
      var html = "";
      for (var i = 0; i < entries.length; i += 1) {
        var entry = entries[i];
        html +=
          '<div class="court-item' +
          (entry.isUser ? " is-user" : "") +
          '">' +
          '<div class="court-item-head">' +
          '<span class="court-item-name">' +
          esc(entry.name) +
          "</span>" +
          (entry.time ? '<span class="court-item-time">' + esc(entry.time) + "</span>" : "") +
          "</div>" +
          '<p class="court-item-text">' +
          esc(entry.text) +
          "</p>" +
          "</div>";
      }
      return html;
    }

    function metaText(entries) {
      var count = entries.length;
      var last = entries[count - 1];
      var words = count === 1 ? "1 statement" : count + " statements";
      return last && last.time ? words + " · " + last.time : words;
    }

    function renderStage() {
      if (!stageView) return;
      var groups = ["bench", "left", "right"];
      /* The session is "live" once counsel takes the floor; until then the
         stage holds only the welcome prompt and the empty benches. */
      var live = stateApp.running || stateApp.ended;
      var sig =
        stateApp.turns.length +
        ":" +
        (stateApp.turns.length ? stateApp.turns[stateApp.turns.length - 1].id : "") +
        ":" +
        (live ? "1" : "0");

      for (var g = 0; g < groups.length; g += 1) {
        var group = groups[g];
        var entries = entriesFor(group);
        var list = stagePanels[group];

        if (list && list.getAttribute("data-sig") !== sig) {
          list.setAttribute("data-sig", sig);
          list.innerHTML = panelHtml(entries, group);
          if (live) list.scrollTop = list.scrollHeight;
        }

        var meta = stageMetas[group];
        if (meta) meta.textContent = entries.length ? metaText(entries) : metaDefaults[group];

        var card = stageCards[group];
        if (!card) continue;
        var last = entries.length ? entries[entries.length - 1] : null;
        var on = Boolean(last) && live;
        card.classList.toggle("is-visible", on);
        if (on) {
          var nameEl = qs("[data-card-name]", card);
          var textEl = qs("[data-card-text]", card);
          if (nameEl) nameEl.textContent = last.name;
          if (textEl) textEl.textContent = last.text;
        }
      }

      showBlock(stageWelcome, !live);
    }

    /* ------------------------------------------------------------------ */
    /* View toggle — the stage and the transcript are two views of one room */
    /* ------------------------------------------------------------------ */

    function defaultView() {
      /* The stage is a room: it needs the width. Phones open on the
         transcript, which reads in a single column. */
      return window.matchMedia("(min-width: 64rem)").matches ? "stage" : "transcript";
    }

    function setView(view) {
      var next = view === "transcript" ? "transcript" : "stage";
      stateApp.view = next;
      showBlock(stageView, next === "stage");
      showBlock(conversationScroll, next === "transcript");
      for (var i = 0; i < viewBtns.length; i += 1) {
        var button = viewBtns[i];
        var on = button.getAttribute("data-view-btn") === next;
        button.setAttribute("aria-pressed", on ? "true" : "false");
        button.className =
          "rounded-full px-3 py-1 text-[0.75rem] font-medium transition-colors duration-200 " +
          (on
            ? "bg-[var(--surface-solid)] text-primary shadow-[var(--shadow-ambient)]"
            : "text-tertiary hover:text-secondary");
      }
      if (next === "transcript") maybeScroll();
    }

    /* ------------------------------------------------------------------ */
    /* Voice: recognition, synthesis, waveform                             */
    /* ------------------------------------------------------------------ */

    var voiceURIRef = null;
    var rateRef = DEFAULT_SPEECH_RATE;
    var unlockedRef = false;
    var seqRef = 0;

    var recognitionRef = null;
    var shouldListenRef = false;
    var bufferRef = "";
    var interimRef = "";
    var silenceRef = null;
    var utteranceStartRef = null;
    var lastActivityRef = null;
    var maxPauseRef = 0;

    var guardRef = null;
    var playPauseRef = null;
    var utteranceRef = null;

    var audioCtx = null;
    var analyserRef = null;
    var micStream = null;
    var rafRef = null;
    var waveBars = [];

    function voiceActive() {
      return (
        isVoice &&
        voiceSupportedFlag &&
        stateApp.running &&
        !stateApp.paused &&
        !stateApp.ended &&
        !stateApp.muted &&
        !stateApp.busy
      );
    }

    function clearSilence() {
      if (silenceRef !== null) {
        window.clearTimeout(silenceRef);
        silenceRef = null;
      }
    }

    function flush() {
      /* Include the trailing interim result: if the recogniser has not finalised
         the last phrase yet, discard nothing the practitioner actually said. */
      var text = (bufferRef + " " + interimRef).trim();
      var start = utteranceStartRef;
      var end = lastActivityRef;
      bufferRef = "";
      interimRef = "";
      utteranceStartRef = null;
      lastActivityRef = null;
      var maxPause = maxPauseRef;
      maxPauseRef = 0;
      voice.interim = "";
      paint();
      if (!text) return;
      sendTurn(text, "voice", {
        text: text,
        durationMs: start !== null && end !== null ? Math.max(0, end - start) : 0,
        maxPauseMs: maxPause,
      });
    }

    function armSilence() {
      clearSilence();
      silenceRef = window.setTimeout(function () {
        silenceRef = null;
        flush();
      }, SILENCE_WINDOW_MS);
    }

    function stopRecognition() {
      shouldListenRef = false;
      clearSilence();
      var rec = recognitionRef;
      recognitionRef = null;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.abort();
        } catch (e) {
          /* already stopped */
        }
      }
      voice.listening = false;
    }

    function startRecognition() {
      var Ctor = recognitionCtor();
      if (!Ctor || recognitionRef) return;

      var rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = "en-IN";

      rec.onstart = function () {
        voice.listening = true;
        paint();
      };

      rec.onresult = function (event) {
        var interimText = "";
        for (var i = event.resultIndex; i < event.results.length; i += 1) {
          var result = event.results[i];
          if (!result) continue;
          var transcript = (result[0] && result[0].transcript) || "";
          if (result.isFinal) {
            bufferRef += transcript + " ";
          } else {
            interimText += transcript;
          }
        }

        var now = performance.now();
        if (utteranceStartRef === null) {
          utteranceStartRef = now;
        } else if (lastActivityRef !== null) {
          var gap = now - lastActivityRef;
          maxPauseRef = Math.min(SILENCE_WINDOW_MS, Math.max(maxPauseRef, gap));
        }
        lastActivityRef = now;

        interimRef = interimText;
        voice.interim = interimText;
        armSilence();
        paint();
      };

      rec.onerror = function (event) {
        if (event.error === "no-speech" || event.error === "aborted") return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          stateApp.voiceError =
            "Microphone access was blocked. Allow it in your browser, or type instead.";
          shouldListenRef = false;
          paint();
          return;
        }
        stateApp.voiceError = "Speech recognition reported a problem. You can keep typing instead.";
        paint();
      };

      rec.onend = function () {
        voice.listening = false;
        recognitionRef = null;
        paint();
        if (shouldListenRef && voiceActive()) {
          /* Browsers end recognition on their own after silence; restart quietly. */
          window.setTimeout(function () {
            if (shouldListenRef && !recognitionRef) {
              try {
                startRecognition();
              } catch (e) {
                /* the next state change will retry */
              }
            }
          }, 120);
        }
      };

      recognitionRef = rec;
      shouldListenRef = true;
      try {
        rec.start();
        stateApp.voiceError = null;
      } catch (e) {
        recognitionRef = null;
        shouldListenRef = false;
      }
    }

    function buildWaveform() {
      if (!waveformEl || waveBars.length) return;
      for (var i = 0; i < BAR_COUNT; i += 1) {
        var span = document.createElement("span");
        span.className = "w-[3px] rounded-full bg-[var(--accent)]";
        span.style.height = "100%";
        span.style.transformOrigin = "center";
        span.style.transition = "transform 90ms linear";
        waveformEl.appendChild(span);
        waveBars.push(span);
      }
    }

    function paintWaveform() {
      if (!waveformEl) return;
      buildWaveform();
      var active = voice.listening;
      for (var i = 0; i < waveBars.length; i += 1) {
        var t = i / (BAR_COUNT - 1);
        var shape = 0.45 + 0.55 * Math.sin(t * Math.PI);
        var offset = 0.55 + ((i * 37) % 45) / 100;
        var scale = active
          ? Math.max(0.08, Math.min(1, 0.1 + voice.level * shape * 1.6 * offset))
          : 0.06;
        waveBars[i].style.transform = "scaleY(" + scale + ")";
        waveBars[i].style.opacity = active ? "0.92" : "0.3";
      }
    }

    function startMicLevel() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then(function (stream) {
          if (!voiceWasActive) {
            stream.getTracks().forEach(function (t) {
              t.stop();
            });
            return;
          }
          micStream = stream;
          var Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          var ctx = new Ctx();
          audioCtx = ctx;
          var source = ctx.createMediaStreamSource(stream);
          var an = ctx.createAnalyser();
          an.fftSize = 512;
          an.smoothingTimeConstant = 0.75;
          source.connect(an);
          analyserRef = an;

          var data = new Uint8Array(an.frequencyBinCount);
          var tick = function () {
            if (!analyserRef) return;
            analyserRef.getByteFrequencyData(data);
            var sum = 0;
            for (var i = 0; i < data.length; i += 1) sum += data[i] * data[i];
            var rms = Math.sqrt(sum / data.length) / 255;
            voice.level = Math.min(1, rms * 2.6);
            paintWaveform();
            rafRef = window.requestAnimationFrame(tick);
          };
          rafRef = window.requestAnimationFrame(tick);
        })
        .catch(function () {
          if (voiceWasActive) {
            stateApp.voiceError =
              "Benchroom could not reach your microphone. You can type instead.";
            paint();
          }
        });
    }

    function stopMicLevel() {
      if (rafRef !== null) {
        window.cancelAnimationFrame(rafRef);
        rafRef = null;
      }
      analyserRef = null;
      if (audioCtx) {
        try {
          audioCtx.close();
        } catch (e) {
          /* already closed */
        }
        audioCtx = null;
      }
      if (micStream) {
        micStream.getTracks().forEach(function (t) {
          t.stop();
        });
        micStream = null;
      }
      voice.level = 0;
      paintWaveform();
    }

    var voiceWasActive = false;

    function syncVoice() {
      if (!voiceSupportedFlag) return;
      var active = voiceActive();
      if (active === voiceWasActive) return;
      voiceWasActive = active;
      if (active) {
        startRecognition();
        startMicLevel();
      } else {
        flush();
        stopRecognition();
        stopMicLevel();
      }
    }

    function clearGuard() {
      if (guardRef !== null) {
        window.clearTimeout(guardRef);
        guardRef = null;
      }
    }
    function clearPlayPause() {
      if (playPauseRef !== null) {
        window.clearTimeout(playPauseRef);
        playPauseRef = null;
      }
    }

    function speak(text, onDone) {
      if (!("speechSynthesis" in window)) {
        if (onDone) onDone();
        return;
      }
      var synth = window.speechSynthesis;
      synth.cancel();
      try {
        synth.resume();
      } catch (e) {
        /* not paused */
      }
      clearGuard();
      clearPlayPause();

      var segments = splitForSpeech(text).map(function (s, i, all) {
        return prosodyFor(s, i, all.length, rateRef);
      });

      seqRef += 1;
      var seq = seqRef;
      var started = false;
      var finished = false;

      function finish() {
        if (finished) return;
        finished = true;
        clearGuard();
        clearPlayPause();
        voice.speaking = false;
        utteranceRef = null;
        paint();
        if (onDone) onDone();
      }

      /* Some browsers silently refuse to speak before a user gesture. If
         playback never begins, release the turn instead of holding the
         microphone hostage. */
      guardRef = window.setTimeout(function () {
        if (!started) finish();
      }, 3000);

      var index = 0;
      function speakNext() {
        if (seq !== seqRef || finished) return;
        var segment = segments[index];
        if (!segment) {
          finish();
          return;
        }

        var utterance = new SpeechSynthesisUtterance(segment.text);
        var list = synth.getVoices();
        var chosen = null;
        for (var i = 0; i < list.length; i += 1) {
          if (list[i].voiceURI === voiceURIRef) {
            chosen = list[i];
            break;
          }
        }
        if (!chosen) chosen = pickBestVoice(list);
        if (chosen) {
          utterance.voice = chosen;
          utterance.lang = chosen.lang;
        } else {
          utterance.lang = "en-IN";
        }
        utterance.rate = segment.rate;
        utterance.pitch = segment.pitch;
        utterance.volume = 1;

        function advance() {
          index += 1;
          if (index >= segments.length) {
            finish();
            return;
          }
          playPauseRef = window.setTimeout(function () {
            playPauseRef = null;
            speakNext();
          }, segment.pauseAfterMs);
        }

        utterance.onstart = function () {
          started = true;
          voice.speaking = true;
          voice.hasSpoken = true;
          paint();
        };
        utterance.onend = function () {
          if (seq !== seqRef || finished) return;
          advance();
        };
        utterance.onerror = function () {
          if (seq !== seqRef || finished) return;
          advance();
        };

        utteranceRef = utterance;
        synth.speak(utterance);
      }

      window.setTimeout(speakNext, 0);
    }

    function stopSpeaking() {
      if (!("speechSynthesis" in window)) return;
      seqRef += 1;
      clearGuard();
      clearPlayPause();
      window.speechSynthesis.cancel();
      utteranceRef = null;
      voice.speaking = false;
      paint();
    }

    function loadVoices() {
      if (!("speechSynthesis" in window)) return;
      var list = window.speechSynthesis.getVoices();
      if (!list.length) return;
      stateApp.voices = list.map(function (v) {
        return { uri: v.voiceURI, label: v.name + " · " + v.lang };
      });

      var known = false;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].voiceURI === voiceURIRef) known = true;
      }
      if (!known) {
        var best = pickBestVoice(list);
        voiceURIRef = best ? best.voiceURI : voiceURIRef;
      }

      if (voiceSelect) {
        voiceSelect.innerHTML = "";
        for (var j = 0; j < list.length; j += 1) {
          var option = document.createElement("option");
          option.value = list[j].voiceURI;
          option.textContent = list[j].name + " · " + list[j].lang;
          voiceSelect.appendChild(option);
        }
        voiceSelect.value = voiceURIRef || "";
      }
      paint();
    }

    function unlock() {
      if (!("speechSynthesis" in window)) return;
      var synth = window.speechSynthesis;
      try {
        synth.resume(); /* a prior cancel() can leave mobile Safari stuck paused */
      } catch (e) {
        /* not paused */
      }
      if (unlockedRef) return;
      unlockedRef = true;
      try {
        var prime = new SpeechSynthesisUtterance(" ");
        prime.volume = 0;
        prime.rate = 1;
        synth.speak(prime);
      } catch (e) {
        /* the synthesiser refused the priming utterance */
      }
      window.setTimeout(loadVoices, 150);
    }

    function lastAssistant() {
      for (var i = stateApp.turns.length - 1; i >= 0; i -= 1) {
        if (stateApp.turns[i].role === "assistant") return stateApp.turns[i];
      }
      return null;
    }

    /* ------------------------------------------------------------------ */
    /* Presentation metrics — only what is actually measured               */
    /* ------------------------------------------------------------------ */

    function countFillers(text) {
      var haystack = " " + String(text).toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ") + " ";
      var out = [];
      for (var f = 0; f < FILLER_WORDS.length; f += 1) {
        var filler = FILLER_WORDS[f];
        var needle = " " + filler + " ";
        var count = 0;
        var index = haystack.indexOf(needle);
        while (index !== -1) {
          count += 1;
          index = haystack.indexOf(needle, index + needle.length - 1);
        }
        if (count) out.push({ word: filler, count: count });
      }
      out.sort(function (a, b) {
        return b.count - a.count;
      });
      return out;
    }

    function buildPresentation() {
      var pace = stats.seconds > 5 ? Math.round((stats.words / stats.seconds) * 60) : null;
      var spoken = stateApp.turns
        .filter(function (turn) {
          return turn.role === "user";
        })
        .map(function (turn) {
          return turn.text;
        })
        .join(" ");
      return {
        paceWpm: pace,
        speakingSeconds: Math.round(stats.seconds),
        longestPauseSeconds: stats.longestPause > 0 ? Math.round(stats.longestPause * 10) / 10 : null,
        fillerWords: countFillers(spoken),
        /* Face-facing is only reported when it is actually measured; Benchroom
           does not run face detection, so this stays unavailable. */
        cameraFacingRatio: null,
        cameraSamples: 0,
      };
    }

    /* ------------------------------------------------------------------ */
    /* Turn handling                                                       */
    /* ------------------------------------------------------------------ */

    function guestTurnConfig() {
      return {
        caseSlug: config.caseSlug,
        userRole: config.userRole,
        aiRole: config.aiRole,
        difficulty: config.difficulty,
        hideJudgment: config.hideJudgment,
        durationMinutes: config.durationMinutes,
        mode: config.mode,
      };
    }

    function guestEvaluateConfig() {
      return {
        caseSlug: config.caseSlug,
        userRole: config.userRole,
        aiRole: config.aiRole,
        difficulty: config.difficulty,
        hideJudgment: config.hideJudgment,
        durationMinutes: config.durationMinutes,
        mode: config.mode,
        cameraEnabled: wantsCamera && config.cameraEnabled,
        recordingConsent: false,
      };
    }

    function sendTurn(raw, turnMode, utterance) {
      var text = (raw || "").trim();
      if (!text || stateApp.busy || stateApp.ended || endingRef) return;

      if (utterance) {
        stats.seconds += utterance.durationMs / 1000;
        stats.words += countWords(text);
        stats.longestPause = Math.max(stats.longestPause, utterance.maxPauseMs / 1000);
      }

      if (!stateApp.running) stateApp.running = true;
      stateApp.input = "";
      if (inputEl) inputEl.value = "";
      stateApp.error = null;

      var history = stateApp.turns.slice();
      var optimistic = {
        id: "local-" + Date.now(),
        sessionId: isPersisted ? sessionId || "session" : "guest",
        index: history.length,
        speaker: "user",
        speakerLabel: "You",
        role: "user",
        text: text,
        createdAt: new Date().toISOString(),
        mode: turnMode,
        citations: [],
      };
      stateApp.turns = history.concat([optimistic]);
      stateApp.busy = true;
      update();

      var body = isPersisted
        ? { sessionId: sessionId, userText: text, mode: turnMode }
        : {
            userText: text,
            mode: turnMode,
            config: guestTurnConfig(),
            history: history,
            coveredIssueIds: stateApp.covered,
          };

      window.benchroom
        .api("/api/courtroom/turn", { method: "POST", body: JSON.stringify(body) })
        .then(function (payload) {
          if (!payload || !payload.aiTurn || !payload.userTurn) {
            throw new Error(
              (payload && payload.error) || "The courtroom could not answer. Please try again."
            );
          }
          var next = stateApp.turns.filter(function (turn) {
            return turn.id !== optimistic.id;
          });
          next.push(payload.userTurn);
          next.push(payload.aiTurn);
          stateApp.turns = next;
          if (payload.coveredIssueIds) stateApp.covered = payload.coveredIssueIds;
          if (payload.notice) stateApp.notice = payload.notice;
          update();

          if (isVoice && voiceSupportedFlag) {
            speak(payload.aiTurn.text, function () {
              stateApp.busy = false;
              update();
            });
          } else {
            stateApp.busy = false;
            update();
          }
        })
        .catch(function (err) {
          stateApp.turns = stateApp.turns.filter(function (turn) {
            return turn.id !== optimistic.id;
          });
          stateApp.busy = false;
          stateApp.input = text;
          if (inputEl) inputEl.value = text;
          stateApp.error = (err && err.message) || "The courtroom could not answer.";
          update();
        });
    }

    /* ------------------------------------------------------------------ */
    /* Controls                                                            */
    /* ------------------------------------------------------------------ */

    function begin() {
      stateApp.running = true;
      stateApp.paused = false;
      stateApp.error = null;
      update();
      if (isVoice && voiceSupportedFlag) {
        var last = lastAssistant();
        if (last) {
          stateApp.busy = true;
          update();
          speak(last.text, function () {
            stateApp.busy = false;
            update();
          });
        }
      }
    }

    function toggleRun() {
      if (stateApp.ended) return;
      if (!stateApp.running) {
        begin();
        return;
      }
      var next = !stateApp.paused;
      stateApp.paused = next;
      if (next) {
        stopSpeaking();
        stateApp.busy = false;
      }
      update();
    }

    function toggleMute() {
      var next = !stateApp.muted;
      stateApp.muted = next;
      if (next) stopSpeaking();
      update();
    }

    function interrupt() {
      stopSpeaking();
      stateApp.busy = false;
      update();
    }

    function changeSpeed(next) {
      stateApp.speechSpeed = next;
      rateRef = SPEECH_SPEEDS[next] || DEFAULT_SPEECH_RATE;
      paint();
    }

    function setCamera(on) {
      stateApp.cameraOn = on;
      if (on) startCamera();
      else stopCamera();
      update();
    }

    function startCamera() {
      if (!cameraSupportedFlag || !cameraVideo) return;
      navigator.mediaDevices
        .getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } } })
        .then(function (stream) {
          if (!stateApp.cameraOn) {
            stream.getTracks().forEach(function (t) {
              t.stop();
            });
            return;
          }
          cameraStream = stream;
          cameraVideo.srcObject = stream;
          var p = cameraVideo.play();
          if (p && p.catch) p.catch(function () {});
        })
        .catch(function () {
          if (stateApp.cameraOn) {
            stateApp.error =
              "Benchroom could not reach your camera. The session continues without it.";
            update();
          }
        });
    }

    var cameraStream = null;

    function stopCamera() {
      if (cameraStream) {
        cameraStream.getTracks().forEach(function (t) {
          t.stop();
        });
        cameraStream = null;
      }
      if (cameraVideo) cameraVideo.srcObject = null;
    }

    function takeNotes() {
      /* The notes field lives in the session panel, so bring the panel up
         first and focus the field once it has settled. */
      setDrawer("right");
      window.setTimeout(function () {
        if (notesEl) notesEl.focus();
      }, 340);
    }

    function endSession() {
      if (endingRef || stateApp.ended) return;
      endingRef = true;
      stateApp.ending = true;
      stateApp.ended = true;
      stateApp.running = false;
      stopSpeaking();
      stateApp.busy = false;
      update();

      var body = isPersisted
        ? {
            sessionId: sessionId,
            elapsedSeconds: stateApp.elapsed,
            notes: stateApp.notes,
            presentation: isVoice ? buildPresentation() : null,
          }
        : {
            elapsedSeconds: stateApp.elapsed,
            notes: stateApp.notes,
            presentation: isVoice ? buildPresentation() : null,
            config: guestEvaluateConfig(),
            transcript: stateApp.turns,
          };

      window.benchroom
        .api("/api/evaluate", { method: "POST", body: JSON.stringify(body) })
        .then(function (payload) {
          if (!payload || !payload.scorecard) {
            throw new Error(
              (payload && payload.error) || "The scorecard could not be produced. Please try again."
            );
          }
          if (isPersisted) {
            window.location.href = "/results?session=" + encodeURIComponent(sessionId);
          } else {
            stashGuestResult(payload.scorecard, stateApp.turns, {
              slug: caseData.slug,
              title: caseData.title,
              shortTitle: caseData.shortTitle,
              citation: caseData.citation,
            });
            window.location.href = "/results?guest=1";
          }
        })
        .catch(function (err) {
          stateApp.error = (err && err.message) || "The scorecard could not be produced.";
          stateApp.ended = false;
          stateApp.running = true;
          endingRef = false;
          stateApp.ending = false;
          update();
        });
    }

    function stashGuestResult(scorecard, transcript, meta) {
      try {
        window.sessionStorage.setItem(GUEST_SCORECARD_KEY, JSON.stringify(scorecard));
        window.sessionStorage.setItem(GUEST_TRANSCRIPT_KEY, JSON.stringify(transcript));
        window.sessionStorage.setItem(GUEST_META_KEY, JSON.stringify(meta));
      } catch (e) {
        /* storage can be unavailable in private modes; the scorecard is still shown once */
      }
    }

    /* ------------------------------------------------------------------ */
    /* Drawers and the transcript modal                                    */
    /* ------------------------------------------------------------------ */

    function setDrawer(side) {
      ["left", "right"].forEach(function (s) {
        var aside = qs('[data-drawer="' + s + '"]', root);
        var open = side === s;

        if (aside) {
          aside.classList.toggle("is-open", open);
          aside.setAttribute("aria-hidden", open ? "false" : "true");
          /* The scroll-reveal observer marks panel content visible while the
             panel is still shut; force it so nothing opens blank. */
          qsa("[data-reveal]", aside).forEach(function (node) {
            node.classList.add("is-visible");
          });
        }
        qsa('[data-drawer-open="' + s + '"]', root).forEach(function (button) {
          button.setAttribute("aria-expanded", open ? "true" : "false");
        });
      });
      stateApp.drawer = side;
    }

    function setTranscriptOpen(open) {
      if (!transcriptModal) return;
      var openCls = transcriptModal.getAttribute("data-open-class");
      var closedCls = transcriptModal.getAttribute("data-closed-class");
      transcriptModal.className = open ? openCls : closedCls;
      stateApp.transcriptOpen = open;
      if (open) renderTranscriptBody();
    }

    /* The Courtroom brief greets counsel on entry and can be reopened at any
       time. While it is open the clock does not run and, in voice mode, the
       microphone does not start — counsel reads first, then takes the floor. */
    function setBriefOpen(open) {
      if (!briefModal) return;
      var openCls = briefModal.getAttribute("data-open-class");
      var closedCls = briefModal.getAttribute("data-closed-class");
      briefModal.className = open ? openCls : closedCls;
      stateApp.briefOpen = open;
      if (!open) maybeAutoStart();
    }

    /* ------------------------------------------------------------------ */
    /* Render                                                              */
    /* ------------------------------------------------------------------ */

    function speakerState() {
      if (stateApp.ended) return { label: "Session ended", live: false };
      if (!stateApp.running) return { label: "Ready when you are", live: false };
      if (stateApp.paused) return { label: "Paused", live: false };
      if (stateApp.busy) {
        return {
          label: (aiRoleLabels[config.aiRole] || "The bench") + " is considering your submission…",
          live: true,
        };
      }
      if (voice.speaking) {
        return { label: (aiRoleLabels[config.aiRole] || "The bench") + " is speaking", live: true };
      }
      if (isVoice && stateApp.muted) return { label: "You are muted — unmute or type", live: false };
      if (voice.interim) return { label: "Listening…", live: true };
      if (isVoice && voice.listening) return { label: "Your turn — the bench is listening", live: true };
      return { label: "Your turn", live: false };
    }

    function statusLine() {
      if (stateApp.ended) return "Session ended";
      if (!stateApp.running) return "Not started";
      if (stateApp.paused) return "Paused";
      return "In session";
    }

    function paint() {
      /* Speaker indicator */
      var sp = speakerState();
      if (speakerDot) {
        speakerDot.classList.toggle("animate-pulse-slow", sp.live);
        speakerDot.classList.toggle("bg-[var(--accent)]", sp.live);
        speakerDot.classList.toggle("bg-[var(--text-tertiary)]", !sp.live);
      }
      if (speakerLabel) speakerLabel.textContent = sp.label;
      showInlineFlex(interruptBtn, voice.speaking || stateApp.busy);

      /* Conversation */
      showBlock(welcomeEl, !stateApp.running && !stateApp.ended);
      if (conversationInner) conversationInner.classList.toggle("animate-rise", stateApp.running && !stateApp.ended);
      var grew = renderTurns();
      showFlex(busyEl, stateApp.busy);
      showBlock(interimEl, Boolean(voice.interim));
      if (interimText) interimText.textContent = voice.interim;

      /* Banners */
      if (demoNotice) {
        showFlex(demoNotice, Boolean(stateApp.notice));
        if (demoNoticeText) demoNoticeText.textContent = stateApp.notice || "";
      }
      showBlock(fallbackBadge, Boolean(stateApp.notice));
      if (errorBanner) {
        showBlock(errorBanner, Boolean(stateApp.error));
        if (errorText) errorText.textContent = stateApp.error || "";
      }
      if (voiceErrorBanner) {
        showBlock(voiceErrorBanner, Boolean(stateApp.voiceError));
        if (voiceErrorText) voiceErrorText.textContent = stateApp.voiceError || "";
      }
      showBlock(voiceUnsupportedEl, isVoice && !voiceSupportedFlag);
      showBlock(cameraUnsupportedEl, wantsCamera && !cameraSupportedFlag);

      /* Composer */
      if (voiceRow) showFlex(voiceRow, isVoice);
      if (inputEl) {
        inputEl.disabled = stateApp.ended;
        inputEl.placeholder = stateApp.ended
          ? "This session has ended."
          : isVoice
            ? "Speak, or type your submission here…"
            : "Type your submission here…";
      }
      if (sendBtn) sendBtn.disabled = stateApp.ended || stateApp.busy || !stateApp.input.trim();
      if (voiceStatusEl) {
        voiceStatusEl.textContent = stateApp.ended
          ? "Ended"
          : !stateApp.running
            ? "Mic off until you start"
            : stateApp.muted
              ? "Muted"
              : voice.listening
                ? "Listening"
                : stateApp.busy
                  ? "Bench speaking"
                  : "Standby";
      }
      if (muteBtn) {
        muteBtn.disabled = stateApp.ended || !voiceSupportedFlag;
        setIcon(muteBtn, "mic-off", stateApp.muted);
        setIcon(muteBtn, "mic", !stateApp.muted);
        muteBtn.setAttribute("aria-pressed", stateApp.muted ? "false" : "true");
        var muteAction = stateApp.muted ? "Unmute microphone" : "Mute microphone";
        muteBtn.setAttribute("aria-label", muteAction);
        muteBtn.setAttribute("title", stateApp.muted ? "Unmute" : "Mute");
      }
      if (replayBtn) {
        setIcon(replayBtn, "volume-off", voice.speaking || stateApp.busy);
        setIcon(replayBtn, "volume", !(voice.speaking || stateApp.busy));
        var replayAction = voice.speaking || stateApp.busy ? "Stop playback" : "Replay the last turn";
        replayBtn.setAttribute("aria-label", replayAction);
        replayBtn.setAttribute("title", replayAction);
      }
      if (cameraToggleBtn) {
        showInlineFlex(cameraToggleBtn, wantsCamera && cameraSupportedFlag);
        setIcon(cameraToggleBtn, "camera", stateApp.cameraOn);
        setIcon(cameraToggleBtn, "camera-off", !stateApp.cameraOn);
        cameraToggleBtn.setAttribute("aria-pressed", stateApp.cameraOn ? "true" : "false");
        cameraToggleBtn.setAttribute("aria-label", stateApp.cameraOn ? "Turn camera off" : "Turn camera on");
        cameraToggleBtn.setAttribute("title", stateApp.cameraOn ? "Camera on" : "Camera off");
      }

      /* Right panel — timer */
      if (timerEl) timerEl.textContent = formatClock(stateApp.elapsed);
      if (timerProgress && limitSeconds) {
        timerProgress.style.width = Math.min(100, (stateApp.elapsed / limitSeconds) * 100) + "%";
      }
      if (statusLineEl) statusLineEl.textContent = statusLine();

      /* Controls */
      if (toggleRunBtn) {
        var runningActive = stateApp.running && !stateApp.paused;
        var activeCls = toggleRunBtn.getAttribute("data-active-class");
        var idleCls = toggleRunBtn.getAttribute("data-idle-class");
        if (activeCls && idleCls) toggleRunBtn.className = runningActive ? activeCls : idleCls;
        toggleRunBtn.disabled = stateApp.ended;
        setIcon(toggleRunBtn, "pause", runningActive);
        setIcon(toggleRunBtn, "play", !runningActive);
        if (runLabel) runLabel.textContent = runningActive ? "Pause" : stateApp.running ? "Resume" : "Start";
      }
      if (muteControl) {
        showInlineFlex(muteControl, isVoice);
        muteControl.disabled = stateApp.ended || !voiceSupportedFlag;
        setIcon(muteControl, "mic-off", stateApp.muted);
        setIcon(muteControl, "mic", !stateApp.muted);
        muteControl.setAttribute("aria-pressed", stateApp.muted ? "false" : "true");
        if (muteLabel) muteLabel.textContent = stateApp.muted ? "Unmute" : "Mute";
      }
      if (cameraControl) {
        showInlineFlex(cameraControl, wantsCamera && cameraSupportedFlag);
        cameraControl.disabled = stateApp.ended;
        setIcon(cameraControl, "camera", stateApp.cameraOn);
        setIcon(cameraControl, "camera-off", !stateApp.cameraOn);
        cameraControl.setAttribute("aria-pressed", stateApp.cameraOn ? "true" : "false");
        if (cameraLabel) cameraLabel.textContent = stateApp.cameraOn ? "Camera on" : "Camera off";
      }
      if (endBtn) endBtn.disabled = stateApp.ending;
      if (endLabel) endLabel.textContent = stateApp.ending ? "Scoring…" : "End session";

      /* Voice panel */
      showBlock(voiceBlock, isVoice && voiceSupportedFlag);
      if (speedGroup) {
        qsa('[role="radio"]', speedGroup).forEach(function (button) {
          var selected = button.getAttribute("value") === stateApp.speechSpeed;
          button.setAttribute("aria-checked", selected ? "true" : "false");
          button.className =
            "rounded-full px-3 py-1.5 text-[0.78rem] font-medium transition-colors duration-200 " +
            (selected
              ? "bg-[var(--surface-solid)] text-primary shadow-[var(--shadow-ambient)]"
              : "text-tertiary hover:text-secondary");
        });
      }
      showFlex(voiceSelectWrap, stateApp.voices.length > 0);

      /* Self-view */
      showBlock(selfviewBlock, wantsCamera && stateApp.cameraOn);
      if (cameraClock) cameraClock.textContent = formatClock(stateApp.cameraSeconds);

      /* Covered issues */
      renderCovered();

      /* Courtroom stage */
      renderStage();

      /* Transcript modal */
      if (stateApp.transcriptOpen && transcriptBody) renderTranscriptBody();

      paintWaveform();

      if (grew) maybeScroll();
    }

    function setIcon(node, name, on) {
      var span = node.querySelector('[data-icon="' + name + '"]');
      if (span) span.classList.toggle("hidden", !on);
    }

    function update() {
      paint();
      syncVoice();
    }

    function maybeScroll() {
      if (!conversationScroll) return;
      var behavior = prefersReduced() ? "auto" : "smooth";
      try {
        conversationScroll.scrollTo({ top: conversationScroll.scrollHeight, behavior: behavior });
      } catch (e) {
        conversationScroll.scrollTop = conversationScroll.scrollHeight;
      }
    }

    /* ------------------------------------------------------------------ */
    /* Wiring                                                              */
    /* ------------------------------------------------------------------ */

    /* Both the stage and the transcript carry a Start button; wire them all. */
    startBtns.forEach(function (button) {
      button.addEventListener("click", function () {
        unlock();
        begin();
      });
    });
    viewBtns.forEach(function (button) {
      button.addEventListener("click", function () {
        setView(button.getAttribute("data-view-btn"));
      });
    });
    if (toggleRunBtn) toggleRunBtn.addEventListener("click", toggleRun);
    if (interruptBtn) interruptBtn.addEventListener("click", interrupt);
    if (muteBtn) muteBtn.addEventListener("click", toggleMute);
    if (muteControl) muteControl.addEventListener("click", toggleMute);

    if (replayBtn) {
      replayBtn.addEventListener("click", function () {
        unlock();
        if (voice.speaking) {
          interrupt();
          return;
        }
        var last = lastAssistant();
        if (last) {
          stateApp.busy = true;
          update();
          speak(last.text, function () {
            stateApp.busy = false;
            update();
          });
        }
      });
    }

    if (cameraToggleBtn) {
      cameraToggleBtn.addEventListener("click", function () {
        setCamera(!stateApp.cameraOn);
      });
    }
    if (cameraControl) {
      cameraControl.addEventListener("click", function () {
        setCamera(!stateApp.cameraOn);
      });
    }

    if (inputEl) {
      inputEl.addEventListener("input", function () {
        stateApp.input = inputEl.value;
        if (sendBtn) sendBtn.disabled = stateApp.ended || stateApp.busy || !stateApp.input.trim();
      });
      inputEl.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          sendTurn(inputEl.value, "text");
        }
      });
    }
    if (sendBtn) {
      sendBtn.addEventListener("click", function () {
        sendTurn(inputEl ? inputEl.value : stateApp.input, "text");
      });
    }

    if (speedGroup) {
      qsa('[role="radio"]', speedGroup).forEach(function (button) {
        button.addEventListener("click", function () {
          changeSpeed(button.getAttribute("value"));
        });
      });
    }

    if (voiceSelect) {
      voiceSelect.addEventListener("change", function () {
        voiceURIRef = voiceSelect.value;
      });
    }

    if (notesEl) {
      notesEl.addEventListener("input", function () {
        stateApp.notes = notesEl.value;
      });
    }
    if (takeNotesBtn) takeNotesBtn.addEventListener("click", takeNotes);
    if (briefOpenBtn) {
      briefOpenBtn.addEventListener("click", function () {
        setBriefOpen(true);
      });
    }
    briefCloseBtns.forEach(function (button) {
      button.addEventListener("click", function () {
        setBriefOpen(false);
      });
    });
    if (briefBackdrop) {
      briefBackdrop.addEventListener("click", function () {
        setBriefOpen(false);
      });
    }
    if (viewTranscriptBtn) {
      viewTranscriptBtn.addEventListener("click", function () {
        setTranscriptOpen(true);
      });
    }
    if (modalClose) {
      modalClose.addEventListener("click", function () {
        setTranscriptOpen(false);
      });
    }
    if (modalBackdrop) {
      modalBackdrop.addEventListener("click", function () {
        setTranscriptOpen(false);
      });
    }
    if (endBtn) endBtn.addEventListener("click", endSession);

    qsa("[data-drawer-open]", root).forEach(function (button) {
      button.addEventListener("click", function (event) {
        event.stopPropagation();
        var side = button.getAttribute("data-drawer-open");
        setDrawer(stateApp.drawer === side ? null : side);
      });
    });
    qsa("[data-drawer-close]", root).forEach(function (button) {
      button.addEventListener("click", function () {
        setDrawer(null);
      });
    });
    /* Clicking anywhere off an open panel — including the transcript — puts
       it away again. */
    document.addEventListener("click", function (event) {
      if (!stateApp.drawer) return;
      var target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-drawer]") || target.closest("[data-dock]")) return;
      setDrawer(null);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (stateApp.briefOpen) setBriefOpen(false);
      else if (stateApp.transcriptOpen) setTranscriptOpen(false);
      else if (stateApp.drawer) setDrawer(null);
    });

    /* ------------------------------------------------------------------ */
    /* First gesture — unlock audio, and replay the opening if unheard     */
    /* ------------------------------------------------------------------ */

    function onFirstGesture() {
      unlock();
      if (isVoice && voiceSupportedFlag && stateApp.running && !stateApp.busy && !voice.hasSpoken) {
        var last = lastAssistant();
        if (last) {
          stateApp.busy = true;
          update();
          speak(last.text, function () {
            stateApp.busy = false;
            update();
          });
        }
      }
    }

    if (isVoice && voiceSupportedFlag) {
      window.addEventListener("pointerdown", unlock, true);
      window.addEventListener("touchend", unlock, true);
      window.addEventListener("keydown", unlock, true);
      window.addEventListener("pointerdown", onFirstGesture, { once: true, capture: true });
      window.addEventListener("touchend", onFirstGesture, { once: true, capture: true });
    }

    /* Voices (and their "voiceschanged" refresh). */
    if ("speechSynthesis" in window) {
      loadVoices();
      var synth = window.speechSynthesis;
      if (synth.addEventListener) synth.addEventListener("voiceschanged", loadVoices);
    }

    /* ------------------------------------------------------------------ */
    /* Lifecycle                                                           */
    /* ------------------------------------------------------------------ */

    /* Timer, camera clock and the automatic end when the limit is reached. */
    window.setInterval(function () {
      if (stateApp.ended) return;
      if (stateApp.running && !stateApp.paused) {
        stateApp.elapsed += 1;
        if (stateApp.cameraOn) stateApp.cameraSeconds += 1;
        paint();
        if (limitSeconds && stateApp.elapsed >= limitSeconds && !endingRef) endSession();
      }
    }, 1000);

    /* Voice mode is hands-free: the microphone and the clock start the moment
       counsel dismisses the brief, so nothing has to be pressed mid-argument. */
    function maybeAutoStart() {
      if (isVoice && voiceSupportedFlag && !stateApp.ended && !autoStartedRef && !stateApp.briefOpen) {
        autoStartedRef = true;
        begin();
      }
    }

    /* Initial paint. */
    if (stateApp.cameraOn) startCamera();
    setDrawer(null);
    setView(stateApp.view || defaultView());
    update();

    /* Counsel reads the brief before the clock or the microphone begins. */
    setBriefOpen(true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
