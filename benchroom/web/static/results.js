/* Benchroom — behaviour for the results/scorecard pages.
 *
 * Ports the client behaviour that used to live in:
 *   - src/components/results/GuestResults.tsx  (reads the browser-only handoff)
 *   - src/components/results/ScorecardView.tsx (transcript modal, download)
 *
 * Guest scorecards are never stored server-side, so this file builds the whole
 * ScorecardView from the sessionStorage payload. For signed-in sessions the
 * scorecard is already server-rendered; this file only wires up the transcript
 * modal and the "Download Scorecard" export.
 *
 * Plain ES5-ish IIFE, no build step, no dependencies.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escAttr(value) {
    return esc(value).replace(/"/g, "&quot;");
  }

  function pluralise(n, singular, plural) {
    return n + " " + (n === 1 ? singular : plural || singular + "s");
  }

  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    return h > 0 ? h + ":" + pad(m) + ":" + pad(sec) : pad(m) + ":" + pad(sec);
  }

  function formatDurationWords(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds || 0));
    if (s < 60) return s + "s";
    var m = Math.round(s / 60);
    if (m < 60) return m + " min";
    var h = Math.floor(m / 60);
    var rem = m % 60;
    return rem ? h + "h " + rem + "m" : h + "h";
  }

  /* The disclaimer is a server-side constant (SCORECARD_DISCLAIMER), not a
   * field on the scorecard object, so it is read from the page payloads the
   * templates embed. The fallback is the same copy, for safety. */
  var DISCLAIMER =
    "These scores are practice feedback produced by Benchroom. They are not " +
    "official competition results, they carry no legal weight, and they are not " +
    "a substitute for assessment by a coach or a moot court panel.";

  function resolveDisclaimer() {
    var node = document.getElementById("scorecard-data");
    if (node) {
      try {
        var parsed = JSON.parse(node.textContent);
        if (parsed && parsed.disclaimer) {
          DISCLAIMER = parsed.disclaimer;
          return;
        }
      } catch (e) { /* fall through to the guest payload */ }
    }
    var guest = document.getElementById("scorecard-disclaimer");
    if (guest) {
      try {
        var value = JSON.parse(guest.textContent);
        if (value) DISCLAIMER = value;
      } catch (e) { /* keep the fallback */ }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Icons (subset of src/components/ui/Icons.tsx)                       */
  /* ------------------------------------------------------------------ */

  var ICONS = {
    sparkle:
      '<path d="M12 4.5 13.6 9 18 10.6 13.6 12.2 12 16.7 10.4 12.2 6 10.6 10.4 9Z"/>' +
      '<path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="M5 12.5 9.5 17 19 7"/>',
    shield:
      '<path d="M12 3.5 19 6v6c0 4-3 7.2-7 8.5-4-1.3-7-4.5-7-8.5V6Z"/>' +
      '<path d="M9.2 12l2 2 3.6-3.8"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M8 20v-6M12.5 20v-10M17 20v-4"/>',
    scales:
      '<path d="M12 4v16M7 20h10M4 8l8-2 8 2"/>' +
      '<path d="M6.5 8 4 13.5a3 3 0 0 0 5 0Z"/>' +
      '<path d="M17.5 8 15 13.5a3 3 0 0 0 5 0Z"/>',
    user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    "arrow-right": '<path d="M5 12h13M13 7l5 5-5 5"/>',
    gavel:
      '<path d="M13.5 4.5 19 10l-2 2-5.5-5.5ZM11 8 4.5 14.5 9 19l6.5-6.5"/>' +
      '<path d="M4 21h9"/>',
    transcript: '<path d="M4 6.5h16M4 11h16M4 15.5h10"/>',
    doc: '<path d="M7 3.5h7L18 7.5V20.5H7Z"/><path d="M13.5 3.5V8H18M10 12h5M10 15.5h5"/>',
    download: '<path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M5 19h14"/>'
  };

  function svg(name, cls) {
    var inner = ICONS[name] || "";
    var klass = cls ? ' class="' + cls + '"' : "";
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + klass + ">" +
      inner + "</svg>"
    );
  }

  /* ------------------------------------------------------------------ */
  /* Class helpers (mirrors partials/ui.html)                            */
  /* ------------------------------------------------------------------ */

  var BTN_BASE =
    "inline-flex select-none items-center justify-center font-medium tracking-[-0.01em] " +
    "transition-[background-color,color,opacity,box-shadow,transform,border-color] duration-200 " +
    "ease-[var(--ease-out-soft)] disabled:cursor-not-allowed disabled:opacity-45 active:translate-y-[0.5px]";

  var BTN_VARIANTS = {
    primary:
      "bg-primary text-inverse border border-transparent shadow-[var(--shadow-ambient),inset_0_1px_0_rgba(255,255,255,0.18)] hover:-translate-y-px hover:opacity-90 active:translate-y-0 active:opacity-100",
    secondary: "glass text-primary hover:bg-[var(--surface-glass-strong)]",
    ghost:
      "bg-transparent text-secondary hover:text-primary hover:bg-[var(--surface-sunken)] border border-transparent",
    quiet: "bg-[var(--surface-sunken)] text-primary border border-hairline hover:border-hairline-strong",
    danger:
      "bg-transparent text-[#b3261e] border border-[color-mix(in_oklab,#b3261e_38%,transparent)] hover:bg-[color-mix(in_oklab,#b3261e_10%,transparent)]"
  };

  var BTN_SIZES = {
    sm: "h-8 px-3 text-[0.8rem] gap-1.5 rounded-full",
    md: "h-10 px-4 text-[0.875rem] gap-2 rounded-full",
    lg: "h-12 px-6 text-[0.95rem] gap-2.5 rounded-full",
    icon: "size-10 rounded-full justify-center"
  };

  function btn(variant, size, extra) {
    return (
      BTN_BASE + " " +
      (BTN_VARIANTS[variant] || BTN_VARIANTS.primary) + " " +
      (BTN_SIZES[size] || BTN_SIZES.md) + " " +
      (extra || "")
    );
  }

  var TONES = {
    neutral: "text-secondary border-hairline bg-[var(--surface-sunken)]",
    accent:
      "text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))] border-[color-mix(in_oklab,var(--accent)_34%,transparent)] bg-[var(--accent-soft)]",
    positive:
      "text-[color-mix(in_oklab,#3a5748_82%,var(--text-primary))] border-[color-mix(in_oklab,#3a5748_34%,transparent)] bg-[color-mix(in_oklab,#3a5748_12%,transparent)]",
    caution:
      "text-[color-mix(in_oklab,#8a6531_82%,var(--text-primary))] border-[color-mix(in_oklab,#8a6531_34%,transparent)] bg-[color-mix(in_oklab,#8a6531_12%,transparent)]",
    critical:
      "text-[color-mix(in_oklab,#b3261e_84%,var(--text-primary))] border-[color-mix(in_oklab,#b3261e_34%,transparent)] bg-[color-mix(in_oklab,#b3261e_10%,transparent)]"
  };

  function badge(tone, inner) {
    return (
      '<span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] ' +
      'font-medium leading-none tracking-[0.01em] ' + (TONES[tone] || TONES.neutral) + '">' +
      inner + "</span>"
    );
  }

  function notice(tone, inner) {
    return (
      '<div class="flex gap-3 rounded-xl border px-4 py-3 text-[0.82rem] leading-relaxed ' +
      (TONES[tone] || TONES.neutral) + '" role="note">' + inner + "</div>"
    );
  }

  var EYEBROW = "text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-tertiary";
  var CARD = "glass relative overflow-hidden rounded-2xl p-5 sm:p-6";
  var CARD_STRONG = "glass-strong relative overflow-hidden rounded-2xl p-5 sm:p-6";

  /* ------------------------------------------------------------------ */
  /* Download export (mirrors buildDownloadHtml in ScorecardView.tsx)    */
  /* ------------------------------------------------------------------ */

  function buildDownloadHtml(scorecard, meta, transcript) {
    var pct =
      scorecard.scoredMax > 0
        ? Math.round((scorecard.overall / scorecard.scoredMax) * 100)
        : 0;

    var criteria = scorecard.criteria
      .map(function (c) {
        var value = c.score === null ? "Not assessed" : c.score + "/" + c.max;
        var evidence = c.evidence.length
          ? "<ul>" +
            c.evidence
              .map(function (e) { return "<li>“" + esc(e.quote) + "”</li>"; })
              .join("") +
            "</ul>"
          : "";
        return (
          '<section class="criterion">' +
          '<div class="row"><strong>' + esc(c.label) + "</strong><span>" + value + "</span></div>" +
          "<p>" + esc(c.comment) + "</p>" + evidence +
          "</section>"
        );
      })
      .join("");

    function list(items) {
      return items.length
        ? "<ul>" + items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>"
        : "<p>None recorded.</p>";
    }

    var transcriptHtml = transcript
      .map(function (t) {
        return (
          '<div class="turn"><span class="who">' + esc(t.speakerLabel) + "</span><p>" +
          esc(t.text) + "</p></div>"
        );
      })
      .join("");

    return (
      '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
      "<title>Benchroom scorecard — " + esc(meta.shortTitle) + "</title>\n" +
      "<style>\n" +
      "  :root{color-scheme:light dark}\n" +
      '  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;\n' +
      "    max-width:46rem;margin:0 auto;padding:3rem 1.5rem;line-height:1.6;color:#111;background:#fff}\n" +
      "  h1{font-size:1.6rem;letter-spacing:-0.02em;margin:0 0 .25rem}\n" +
      "  h2{font-size:1rem;text-transform:uppercase;letter-spacing:.14em;color:#666;\n" +
      "    margin:2.5rem 0 .75rem;font-weight:600}\n" +
      "  .meta{color:#666;font-size:.85rem;margin:0 0 2rem}\n" +
      "  .total{font-size:2.6rem;font-weight:700;letter-spacing:-0.04em;margin:.5rem 0}\n" +
      "  .criterion{border-top:1px solid #e5e5e5;padding:1rem 0}\n" +
      "  .row{display:flex;justify-content:space-between;gap:1rem}\n" +
      "  ul{padding-left:1.1rem;margin:.5rem 0}\n" +
      "  li{margin:.25rem 0;color:#444}\n" +
      "  .turn{border-top:1px solid #eee;padding:.75rem 0}\n" +
      "  .who{font-size:.7rem;text-transform:uppercase;letter-spacing:.12em;color:#888;font-weight:600}\n" +
      "  .disclaimer{margin-top:3rem;padding:1rem;background:#f5f5f5;border-radius:.75rem;font-size:.85rem;color:#444}\n" +
      "  @media (prefers-color-scheme:dark){body{background:#0b0b0c;color:#f2f2f2}\n" +
      "    h2{color:#9a9a9a}.meta{color:#9a9a9a}.criterion{border-color:#26262a}li{color:#c9c9c9}\n" +
      "    .turn{border-color:#1e1e22}.who{color:#8a8a8a}.disclaimer{background:#17171a;color:#c9c9c9}}\n" +
      "</style></head>\n<body>\n" +
      "  <h1>Benchroom scorecard — " + esc(meta.shortTitle) + "</h1>\n" +
      '  <p class="meta">' + esc(meta.citation) + " · " +
      (scorecard.engine === "live" ? "Live AI session" : "Demo mode session") + " · " +
      esc(scorecard.engineLabel) + "</p>\n\n" +
      "  <h2>Overall</h2>\n" +
      '  <p class="total">' + pct + " / 100</p>\n" +
      '  <p class="meta">Sum of assessed criteria: ' + scorecard.overall + " of " +
      scorecard.scoredMax + " available marks.</p>\n  " +
      (scorecard.unavailableCriteria.length
        ? '<p class="meta">Not assessed: ' +
          scorecard.unavailableCriteria.map(function (c) { return esc(c.label); }).join(", ") +
          ". " + esc(scorecard.methodology) + "</p>"
        : '<p class="meta">' + esc(scorecard.methodology) + "</p>") +
      "\n\n  <h2>Criteria</h2>\n  " + criteria +
      "\n\n  <h2>Strongest argument</h2>\n  " +
      (scorecard.strongestArgument
        ? "<p>“" + esc(scorecard.strongestArgument.quote) + "”</p><p class=\"meta\">" + esc(scorecard.strongestArgument.reason) + "</p>"
        : "<p>None identified.</p>") +
      "\n\n  <h2>Weakest argument</h2>\n  " +
      (scorecard.weakestArgument
        ? "<p>“" + esc(scorecard.weakestArgument.quote) + "”</p><p class=\"meta\">" + esc(scorecard.weakestArgument.reason) + "</p>"
        : "<p>None identified.</p>") +
      "\n\n  <h2>Missed legal issues</h2>\n  " +
      list(scorecard.missedIssues.map(function (m) { return m.text + " — " + m.note; })) +
      "\n\n  <h2>Incorrect legal references</h2>\n  " +
      list(scorecard.incorrectReferences.map(function (r) { return r.claim + " — " + r.note; })) +
      "\n\n  <h2>Suggested improvements</h2>\n  " + list(scorecard.improvements) +
      "\n\n  <h2>Suggested counterarguments</h2>\n  " + list(scorecard.suggestedCounterarguments) +
      "\n\n  <h2>Example of a stronger argument</h2>\n  " +
      (scorecard.strongerArgumentExample
        ? '<p class="meta">' + esc(scorecard.strongerArgumentExample.issueText) + "</p><p>" +
          esc(scorecard.strongerArgumentExample.text) + "</p>"
        : "<p>None provided.</p>") +
      "\n\n  <h2>Engagement</h2>\n" +
      '  <p class="meta">' + pluralise(scorecard.engagement.userTurns, "submission") + " · " +
      scorecard.engagement.userWords + " words · " +
      formatDurationWords(scorecard.engagement.speakingSeconds) + " speaking · " +
      scorecard.engagement.coveredIssues.length + " of " + scorecard.engagement.totalIssues +
      " issues covered · " + formatDurationWords(scorecard.engagement.durationSeconds) +
      " on the clock.</p>\n\n" +
      "  <h2>Transcript</h2>\n  " + (transcriptHtml || "<p>No transcript recorded.</p>") +
      "\n\n  <p class=\"disclaimer\">" + esc(DISCLAIMER) + "</p>\n</body></html>"
    );
  }

  /* ------------------------------------------------------------------ */
  /* ScorecardView — guest hydration                                     */
  /* ------------------------------------------------------------------ */

  function progressBar(value, max) {
    var pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
    return (
      '<div class="flex flex-col gap-1.5">' +
      '<div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]" ' +
      'role="progressbar" aria-valuenow="' + Math.round(pct) + '" aria-valuemin="0" aria-valuemax="100">' +
      '<div class="h-full rounded-full bg-[var(--accent)] transition-[width] duration-700 ' +
      'ease-[var(--ease-out-soft)]" style="width: ' + pct + '%"></div></div></div>'
    );
  }

  function stat(label, value, hint) {
    return (
      '<div class="flex flex-col gap-1.5">' +
      '<span class="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-tertiary">' + esc(label) + "</span>" +
      '<span class="text-[1.6rem] font-semibold leading-none tracking-[-0.03em] text-primary">' + value + "</span>" +
      (hint ? '<span class="text-[0.78rem] text-tertiary">' + hint + "</span>" : "") +
      "</div>"
    );
  }

  function transcriptModalHtml(transcript) {
    var body;
    if (!transcript.length) {
      body = '<p class="text-[0.875rem] text-secondary">This session has no transcript.</p>';
    } else {
      body =
        '<ol class="flex flex-col gap-4">' +
        transcript
          .map(function (turn) {
            var citations = "";
            if (turn.citations && turn.citations.length) {
              citations =
                '<div class="flex flex-wrap gap-1.5">' +
                turn.citations
                  .map(function (c) {
                    return (
                      '<a href="' + escAttr(c.url) + '" target="_blank" rel="noopener noreferrer" ' +
                      'class="inline-flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 ' +
                      'text-[0.68rem] text-tertiary transition-colors hover:text-secondary">' +
                      svg("doc", "size-3") + esc(c.label) + "</a>"
                    );
                  })
                  .join("") +
                "</div>";
            }
            return (
              '<li class="flex flex-col gap-1.5">' +
              '<div class="flex items-center gap-2">' +
              '<span class="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-tertiary">' + esc(turn.speakerLabel) + "</span>" +
              (turn.mode === "voice" ? '<span class="text-[0.7rem] text-tertiary">· spoken</span>' : "") +
              "</div>" +
              '<p class="text-[0.875rem] leading-relaxed text-secondary">' + esc(turn.text) + "</p>" +
              citations +
              "</li>"
            );
          })
          .join("") +
        "</ol>";
    }
    return (
      '<div data-transcript-modal hidden class="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">' +
      '<div class="absolute inset-0 animate-fade bg-[color-mix(in_oklab,var(--surface-page)_62%,#000)] backdrop-blur-md" data-transcript-close aria-hidden="true"></div>' +
      '<div role="dialog" aria-modal="true" aria-label="Session transcript" ' +
      'class="glass-strong sheen relative w-full max-w-3xl animate-rise overflow-hidden rounded-2xl">' +
      '<div class="flex flex-col gap-1.5 border-b border-hairline px-5 py-4 sm:px-6">' +
      '<h2 class="text-[1.05rem] font-semibold tracking-[-0.02em] text-primary">Session transcript</h2>' +
      '<p class="text-[0.82rem] leading-relaxed text-secondary">' +
      esc(pluralise(transcript.length, "turn")) + " as recorded during this session.</p></div>" +
      '<div class="max-h-[60vh] overflow-y-auto px-5 py-4 sm:px-6">' + body + "</div></div></div>"
    );
  }

  function scorecardHtml(scorecard, transcript, meta, signedIn) {
    var live = scorecard.engine === "live";
    var assessed = scorecard.criteria.filter(function (c) { return c.score !== null; });
    var practiceHref = meta.slug ? "/practice?case=" + meta.slug : "/practice";
    var caseHref = meta.slug ? "/cases/" + meta.slug : "/cases";
    var ringPct =
      scorecard.scoredMax > 0
        ? Math.min(100, Math.max(0, (scorecard.overall / scorecard.scoredMax) * 100))
        : 0;

    var html = '<div class="flex animate-rise flex-col gap-8">';

    /* Header */
    html +=
      '<header class="flex flex-col gap-4">' +
      '<div class="flex flex-wrap items-center gap-2">' +
      badge(live ? "accent" : "caution", live ? "Live AI session" : "Demo mode session") +
      badge("neutral", esc(scorecard.engineLabel)) +
      (signedIn ? "" : badge("neutral", "Not saved — guest session")) +
      "</div>" +
      '<nav aria-label="Breadcrumb" class="text-[0.8rem]">' +
      '<a href="/cases" class="text-tertiary transition-colors hover:text-secondary">Case Library</a>' +
      '<span class="mx-2 text-tertiary">/</span>' +
      '<span class="text-secondary">' + esc(meta.shortTitle) + "</span></nav>" +
      '<div class="flex flex-col gap-2">' +
      '<p class="' + EYEBROW + '">Moot court scorecard</p>' +
      '<h1 class="text-balance text-[1.75rem] font-semibold leading-[1.14] tracking-[-0.035em] text-primary sm:text-[2.1rem]">' +
      esc(meta.title) + "</h1>" +
      '<p class="text-[0.85rem] text-tertiary">' + esc(meta.citation) + "</p></div></header>";

    /* Disclaimer */
    html += notice("neutral", '<span class="mt-0.5 shrink-0">' + svg("sparkle", "size-4") + "</span>" +
      '<div class="flex flex-col gap-1"><span class="text-pretty opacity-90">' +
      esc(DISCLAIMER) + "</span></div>");

    /* Overall */
    var marks =
      scorecard.overall + " of " + scorecard.scoredMax + " available marks" +
      (scorecard.unavailableCriteria.length
        ? " — " + pluralise(scorecard.unavailableCriteria.length, "criterion", "criteria") +
          " could not be assessed and are excluded."
        : ".");
    html +=
      '<div class="' + CARD_STRONG + ' flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">' +
      '<div class="relative grid size-[8.5rem] shrink-0 place-items-center rounded-full" ' +
      'style="background: conic-gradient(var(--accent) ' + ringPct * 3.6 + 'deg, var(--surface-sunken) 0deg)" ' +
      'role="img" aria-label="' + escAttr("Overall score " + scorecard.overall + " out of " + scorecard.scoredMax) + '">' +
      '<div class="grid size-[6.6rem] place-items-center rounded-full bg-[var(--surface-solid)] text-center">' +
      '<div class="flex flex-col items-center leading-none">' +
      '<span class="text-[2rem] font-semibold tracking-[-0.04em] text-primary">' + Math.round(ringPct) + "</span>" +
      '<span class="mt-1 text-[0.7rem] font-medium uppercase tracking-[0.14em] text-tertiary">' +
      scorecard.overall + "/" + scorecard.scoredMax + "</span></div></div></div>" +
      '<div class="flex min-w-0 flex-1 flex-col gap-4">' +
      '<div class="flex flex-col gap-1"><p class="' + EYEBROW + '">Overall</p>' +
      '<p class="text-[0.95rem] leading-relaxed text-secondary">' + esc(marks) + "</p></div>" +
      '<dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">' +
      stat("Submissions", scorecard.engagement.userTurns) +
      stat("Words", scorecard.engagement.userWords) +
      stat("Speaking", formatDurationWords(scorecard.engagement.speakingSeconds)) +
      stat("Issues covered", scorecard.engagement.coveredIssues.length + "/" + scorecard.engagement.totalIssues) +
      "</dl></div></div>";

    /* Methodology */
    html +=
      '<div class="' + CARD + ' flex flex-col gap-3">' +
      '<p class="' + EYEBROW + '">How this score was calculated</p>' +
      '<p class="text-[0.875rem] leading-relaxed text-secondary">' + esc(scorecard.methodology) + "</p>";
    if (scorecard.unavailableCriteria.length) {
      html += '<ul class="flex flex-col gap-2 pt-1">' +
        scorecard.unavailableCriteria
          .map(function (c) {
            return '<li class="flex gap-2.5 text-[0.83rem] leading-relaxed text-secondary">' +
              svg("close", "mt-0.5 size-4 shrink-0 text-tertiary") +
              "<span><strong class=\"font-semibold text-primary\">" + esc(c.label) +
              "</strong> — " + esc(c.reason) + "</span></li>";
          })
          .join("") + "</ul>";
    }
    html += "</div>";

    /* Criteria */
    html +=
      '<section aria-labelledby="criteria-heading" class="flex flex-col gap-4">' +
      '<h2 id="criteria-heading" class="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary">Criterion by criterion</h2>' +
      '<ul class="flex flex-col gap-3">';
    scorecard.criteria.forEach(function (c) {
      var unassessed = c.score === null;
      html +=
        "<li><div class=\"" + CARD + " flex flex-col gap-3\">" +
        '<div class="flex flex-wrap items-baseline justify-between gap-2">' +
        '<span class="text-[0.95rem] font-medium text-primary">' + esc(c.label) + "</span>" +
        '<span class="inline-flex items-center gap-2">' +
        (unassessed
          ? badge("neutral", "Not assessed")
          : '<span class="text-[0.95rem] font-semibold tabular-nums text-primary">' + c.score + "</span>" +
            '<span class="text-[0.8rem] text-tertiary">/ ' + c.max + "</span>") +
        "</span></div>" +
        (unassessed ? "" : progressBar(c.score, c.max)) +
        '<p class="text-[0.85rem] leading-relaxed text-secondary">' + esc(c.comment) + "</p>";
      if (c.evidence && c.evidence.length) {
        html += '<ul class="flex flex-col gap-2">' +
          c.evidence
            .map(function (e) {
              return '<li class="rounded-lg border border-hairline bg-[var(--surface-sunken)] px-3 py-2 ' +
                'text-[0.8rem] italic leading-relaxed text-secondary">“' + esc(e.quote) + "”</li>";
            })
            .join("") + "</ul>";
      }
      html += "</div></li>";
    });
    html += "</ul>";
    if (!assessed.length) {
      html += notice("caution",
        '<div class="flex flex-col gap-1"><span class="text-pretty opacity-90">None of the criteria could be ' +
        "assessed from this session&rsquo;s transcript. The overall figure above reflects that, and no score " +
        "is invented to fill the gap.</span></div>");
    }
    html += "</section>";

    /* Strongest / weakest */
    function argumentCard(iconName, iconCls, label, arg, empty) {
      return (
        '<div class="' + CARD + ' flex h-full flex-col gap-3">' +
        '<span class="inline-flex items-center gap-2 text-tertiary">' + svg(iconName, iconCls) +
        '<span class="' + EYEBROW + '">' + esc(label) + "</span></span>" +
        (arg
          ? '<p class="text-[0.9rem] italic leading-relaxed text-primary">“' + esc(arg.quote) + "”</p>" +
            '<p class="text-[0.83rem] leading-relaxed text-secondary">' + esc(arg.reason) + "</p>"
          : '<p class="text-[0.85rem] text-tertiary">' + esc(empty) + "</p>") +
        "</div>"
      );
    }
    html +=
      '<div class="grid gap-4 sm:grid-cols-2">' +
      '<div class="h-full">' +
      argumentCard("check", "size-4 text-[var(--accent)]", "Strongest argument", scorecard.strongestArgument, "None identified in this session.") +
      "</div>" +
      '<div class="h-full">' +
      argumentCard("close", "size-4", "Weakest argument", scorecard.weakestArgument, "None identified in this session.") +
      "</div></div>";

    /* Missed issues */
    html +=
      '<section aria-labelledby="missed-heading" class="flex flex-col gap-3">' +
      '<h2 id="missed-heading" class="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary">Issues you did not reach</h2>';
    if (scorecard.missedIssues.length) {
      html += '<ul class="flex flex-col gap-3">' +
        scorecard.missedIssues
          .map(function (m) {
            return "<li><div class=\"" + CARD + " flex flex-col gap-2\">" +
              '<p class="text-[0.9rem] leading-relaxed text-primary">' + esc(m.text) + "</p>" +
              '<p class="text-[0.83rem] leading-relaxed text-secondary">' + esc(m.note) + "</p></div></li>";
          })
          .join("") + "</ul>";
    } else {
      html += '<p class="text-[0.875rem] text-secondary">Every issue before the court was addressed at least in passing. Well covered.</p>';
    }
    html += "</section>";

    /* Incorrect references */
    if (scorecard.incorrectReferences.length) {
      html +=
        '<section aria-labelledby="incorrect-heading" class="flex flex-col gap-3">' +
        '<h2 id="incorrect-heading" class="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary">References to check</h2>' +
        notice("caution", '<span class="mt-0.5 shrink-0">' + svg("shield", "size-4") + "</span>" +
          '<div class="flex flex-col gap-1"><span class="text-pretty opacity-90">These are flagged only where a ' +
          "provision or authority could not be verified against the case material. Always confirm the primary " +
          "source before relying on it.</span></div>") +
        '<ul class="flex flex-col gap-3">' +
        scorecard.incorrectReferences
          .map(function (r) {
            return "<li><div class=\"" + CARD + " flex flex-col gap-2\">" +
              '<p class="text-[0.88rem] italic leading-relaxed text-primary">“' + esc(r.claim) + "”</p>" +
              '<p class="text-[0.83rem] leading-relaxed text-secondary">' + esc(r.note) + "</p></div></li>";
          })
          .join("") + "</ul></section>";
    }

    /* Improvements / counterarguments */
    function listCard(iconName, label, items, emptyIcon, emptyText) {
      var body;
      if (items.length) {
        body = '<ul class="flex flex-col gap-2.5">' +
          items
            .map(function (item) {
              return '<li class="flex gap-2.5 text-[0.86rem] leading-relaxed text-secondary">' +
                svg(emptyIcon, "mt-0.5 size-4 shrink-0 text-[var(--hairline-strong)]") + esc(item) + "</li>";
            })
            .join("") + "</ul>";
      } else {
        body = '<p class="text-[0.85rem] text-tertiary">' + esc(emptyText) + "</p>";
      }
      return (
        '<div class="' + CARD + ' flex h-full flex-col gap-3">' +
        '<span class="inline-flex items-center gap-2 text-tertiary">' + svg(iconName, "size-4") +
        '<span class="' + EYEBROW + '">' + esc(label) + "</span></span>" + body + "</div>"
      );
    }
    html +=
      '<div class="grid gap-4 lg:grid-cols-2">' +
      '<div class="h-full">' +
      listCard("chart", "Suggested improvements", scorecard.improvements, "arrow-right", "No specific improvements were identified.") +
      "</div>" +
      '<div class="h-full">' +
      listCard("scales", "Counterarguments to prepare", scorecard.suggestedCounterarguments, "user", "No counterarguments were suggested.") +
      "</div></div>";

    /* Stronger argument example */
    if (scorecard.strongerArgumentExample) {
      html +=
        '<div class="' + CARD + ' flex flex-col gap-3">' +
        '<span class="inline-flex items-center gap-2 text-tertiary">' + svg("gavel", "size-4") +
        '<span class="' + EYEBROW + '">Example of a stronger argument</span></span>' +
        '<p class="text-[0.8rem] font-medium uppercase tracking-[0.12em] text-tertiary">' +
        esc(scorecard.strongerArgumentExample.issueText) + "</p>" +
        '<p class="text-[0.92rem] leading-relaxed text-primary">' +
        esc(scorecard.strongerArgumentExample.text) + "</p></div>";
    }

    /* Presentation */
    if (scorecard.presentation) {
      var p = scorecard.presentation;
      var pace = p.paceWpm === null ? "—" : String(p.paceWpm);
      var longest = p.longestPauseSeconds === null ? "—" : formatClock(p.longestPauseSeconds);
      var away = p.cameraFacingRatio === null ? "—" : Math.round((1 - p.cameraFacingRatio) * 100) + "%";
      html +=
        '<div class="' + CARD + ' flex flex-col gap-3">' +
        '<span class="inline-flex items-center gap-2 text-tertiary">' + svg("transcript", "size-4") +
        '<span class="' + EYEBROW + '">Presentation (observable measures only)</span></span>' +
        '<dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">' +
        stat("Pace", pace, p.paceWpm === null ? "Not measured" : "words per minute") +
        stat("Speaking time", formatDurationWords(p.speakingSeconds)) +
        stat("Longest pause", longest) +
        stat("Looking away", away, p.cameraFacingRatio === null ? "Not measured" : "from " + p.cameraSamples + " samples") +
        "</dl>";
      if (p.fillerWords && p.fillerWords.length) {
        html += '<p class="text-[0.83rem] leading-relaxed text-secondary">Filler words counted: ' +
          p.fillerWords.map(function (f) { return f.word + " (" + f.count + ")"; }).join(", ") + ".</p>";
      }
      html += '<p class="text-[0.78rem] leading-relaxed text-tertiary">These are measurable properties of your ' +
        "speech only. Benchroom does not infer personality, honesty, emotion or competence from your voice " +
        "or appearance.</p></div>";
    }

    /* Actions */
    html +=
      '<div class="' + CARD_STRONG + ' flex flex-col gap-4">' +
      '<div class="flex flex-wrap items-center gap-3">' +
      '<a href="' + escAttr(practiceHref) + '" class="' + btn("primary", "lg") + '">' +
      svg("gavel", "size-[18px]") + "Practice Again</a>" +
      '<a href="' + escAttr(caseHref) + '" class="' + btn("secondary", "lg") + '">Review Case</a>' +
      '<button type="button" data-download-scorecard class="' + btn("secondary", "lg") + '">' +
      svg("download", "size-[18px]") + "Download Scorecard</button>" +
      '<a href="/dashboard" class="' + btn("ghost", "lg") + '">View Dashboard</a></div>';
    if (!signedIn) {
      html += notice("neutral",
        '<div class="flex flex-col gap-1"><span class="text-pretty opacity-90">This was a guest session, so the ' +
        'scorecard lives only in this browser tab. <a href="/signin?next=' +
        encodeURIComponent(practiceHref) + '" class="font-medium underline decoration-[var(--hairline-strong)] ' +
        'underline-offset-4">Create an account</a> to keep your transcript and history.</span></div>');
    }
    html +=
      '<button type="button" data-transcript-open class="' + btn("quiet", "sm", "self-start") + '">' +
      svg("transcript", "size-4") + "View session transcript</button></div>";

    html += "</div>";
    html += transcriptModalHtml(transcript);
    return html;
  }

  /* ------------------------------------------------------------------ */
  /* Behaviour                                                           */
  /* ------------------------------------------------------------------ */

  var scorecardPayload = null;
  var transcriptPayload = null;
  var metaPayload = null;

  function readPayload() {
    var node = document.getElementById("scorecard-data");
    if (!node) return false;
    try {
      var parsed = JSON.parse(node.textContent);
      scorecardPayload = parsed.scorecard;
      transcriptPayload = parsed.transcript || [];
      metaPayload = parsed.meta || null;
      return true;
    } catch (e) {
      return false;
    }
  }

  function initGuest() {
    var root = document.querySelector("[data-guest-root]");
    if (!root) return;

    var loading = root.querySelector("[data-guest-loading]");
    var empty = root.querySelector("[data-guest-empty]");
    var mount = root.querySelector("[data-guest-scorecard]");

    var scorecard = null;
    var transcript = [];
    var meta = null;
    try {
      var raw = window.sessionStorage.getItem("benchroom:guest-scorecard");
      if (raw) {
        scorecard = JSON.parse(raw);
        var rawTranscript = window.sessionStorage.getItem("benchroom:guest-transcript");
        var rawMeta = window.sessionStorage.getItem("benchroom:guest-meta");
        transcript = rawTranscript ? JSON.parse(rawTranscript) : [];
        meta = rawMeta ? JSON.parse(rawMeta) : null;
      }
    } catch (e) {
      scorecard = null;
    }

    if (loading) loading.hidden = true;

    if (!scorecard) {
      if (empty) empty.hidden = false;
      return;
    }

    var viewMeta = {
      slug: (meta && meta.slug) || null,
      title: (meta && meta.title) || "Your moot court session",
      shortTitle: (meta && meta.shortTitle) || "Session",
      citation: (meta && meta.citation) || "Guest session"
    };
    mount.innerHTML = scorecardHtml(scorecard, transcript, viewMeta, false);
    mount.hidden = false;
  }

  function initModal() {
    var openers = document.querySelectorAll("[data-transcript-open]");
    if (!openers.length) return;

    function findModal() { return document.querySelector("[data-transcript-modal]"); }

    function open() {
      var modal = findModal();
      if (!modal) return;
      modal.hidden = false;
      var focusable = modal.querySelector("button, [href], input, textarea");
      if (focusable) focusable.focus();
    }
    function close() {
      var modal = findModal();
      if (modal) modal.hidden = true;
    }

    Array.prototype.slice.call(openers).forEach(function (node) {
      node.addEventListener("click", open);
    });

    document.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("[data-transcript-close]")) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
  }

  function initDownload() {
    readPayload();
    var button = document.querySelector("[data-download-scorecard]");
    if (!button || !scorecardPayload) return;

    button.addEventListener("click", function () {
      var html = buildDownloadHtml(scorecardPayload, metaPayload, transcriptPayload);
      var blob = new Blob([html], { type: "text/html" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "benchroom-scorecard-" + ((metaPayload && metaPayload.slug) || "session") + ".html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  function boot() {
    resolveDisclaimer();
    initGuest();
    initModal();
    initDownload();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
