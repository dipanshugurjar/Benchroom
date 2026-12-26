/* Benchroom — page behaviour for the practice surfaces.
 *
 * Ports the two client components that used to be React:
 *   - `src/components/practice/CasePicker.tsx`   — the debounced case search
 *   - `src/components/practice/PracticeSetup.tsx` — the setup form and entry
 *
 * Both pages render fully on the server; this file only upgrades them. With no
 * JavaScript the case list and the form still work as plain links and inputs.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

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

  function pluralise(n, singular) {
    return n + " " + (n === 1 ? singular : singular + "s");
  }

  /* Badge class strings, mirroring `partials/ui.html`'s `badge_cls`. */
  var BADGE_BASE =
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium leading-none tracking-[0.01em]";
  var TONES = {
    neutral: "text-secondary border-hairline bg-[var(--surface-sunken)]",
    accent:
      "text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))] border-[color-mix(in_oklab,var(--accent)_34%,transparent)] bg-[var(--accent-soft)]",
    positive:
      "text-[color-mix(in_oklab,#3a5748_82%,var(--text-primary))] border-[color-mix(in_oklab,#3a5748_34%,transparent)] bg-[color-mix(in_oklab,#3a5748_12%,transparent)]",
    caution:
      "text-[color-mix(in_oklab,#8a6531_82%,var(--text-primary))] border-[color-mix(in_oklab,#8a6531_34%,transparent)] bg-[color-mix(in_oklab,#8a6531_12%,transparent)]",
  };
  function badge(tone) {
    return BADGE_BASE + " " + (TONES[tone] || TONES.neutral);
  }
  function toneForDifficulty(difficulty) {
    if (difficulty === "Beginner") return "positive";
    if (difficulty === "Advanced") return "caution";
    if (difficulty === "Senior Counsel") return "accent";
    return "neutral";
  }

  var ARROW =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4 shrink-0 text-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-secondary"><path d="M5 12h13M13 7l5 5-5 5"/></svg>';

  /* ------------------------------------------------------------------ */
  /* Case picker — debounced search against /api/cases                   */
  /* ------------------------------------------------------------------ */

  function initPicker() {
    var root = document.querySelector("[data-picker-root]");
    if (!root) return;

    var input = root.querySelector("[data-picker-search]");
    var rows = root.querySelector("[data-picker-rows]");
    var loading = root.querySelector("[data-picker-loading]");
    var empty = root.querySelector("[data-picker-empty]");
    var count = root.querySelector("[data-picker-count]");
    var clear = root.querySelector("[data-picker-clear]");
    if (!input || !rows) return;

    var timer = 0;
    var generation = 0;

    function show(node, on) {
      if (node) node.classList.toggle("hidden", !on);
    }

    function rowHtml(row) {
      return (
        '<a href="/practice?case=' +
        encodeURIComponent(row.slug) +
        '" class="glass group flex items-center gap-4 rounded-2xl p-4 transition-colors duration-200 sm:p-5 hover:bg-[var(--surface-glass-strong)]">' +
        '<div class="min-w-0 flex-1">' +
        '<p class="truncate text-[0.95rem] font-semibold tracking-[-0.02em] text-primary">' +
        esc(row.shortTitle) +
        "</p>" +
        '<p class="mt-0.5 truncate text-[0.76rem] text-tertiary">' +
        esc(row.citation) +
        " · " +
        esc(row.primaryCategory) +
        "</p>" +
        '<div class="mt-2 flex flex-wrap items-center gap-2">' +
        '<span class="' +
        badge("neutral") +
        '">' +
        esc(row.year) +
        "</span>" +
        '<span class="' +
        badge(toneForDifficulty(row.difficulty)) +
        '">' +
        esc(row.difficulty) +
        "</span>" +
        "</div></div>" +
        ARROW +
        "</a>"
      );
    }

    function search(query) {
      var token = ++generation;
      show(loading, true);
      show(empty, false);
      if (count) count.textContent = "Searching…";

      var path = "/api/cases" + (query ? "?q=" + encodeURIComponent(query) : "");

      window.benchroom
        .api(path)
        .then(function (data) {
          if (token !== generation) return;
          var list = (data && data.results) || [];
          show(loading, false);
          if (!list.length) {
            rows.innerHTML = "";
            show(rows, false);
            show(empty, true);
            if (count) count.textContent = pluralise(0, "case");
            return;
          }
          show(empty, false);
          show(rows, true);
          var html = "";
          for (var i = 0; i < list.length; i++) html += rowHtml(list[i]);
          rows.innerHTML = html;
          if (count) count.textContent = pluralise(list.length, "case");
        })
        .catch(function () {
          if (token !== generation) return;
          show(loading, false);
          rows.innerHTML = "";
          show(rows, false);
          show(empty, true);
          if (count) count.textContent = pluralise(0, "case");
        });
    }

    input.addEventListener("input", function () {
      var query = input.value.trim();
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        search(query);
      }, 220);
    });

    if (clear) {
      clear.addEventListener("click", function () {
        input.value = "";
        try {
          input.focus();
        } catch (e) {
          /* focus is best-effort */
        }
        search("");
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Setup form                                                          */
  /* ------------------------------------------------------------------ */

  function initSetup() {
    var root = document.querySelector("[data-practice-root]");
    if (!root) return;

    var state = readState("practice-state") || {};
    var roleLabels = state.roleLabels || {};
    var aiRoleLabels = state.aiRoleLabels || {};
    var modeLabels = state.modeLabels || {};

    var voiceSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    var cameraSupported = Boolean(
      navigator.mediaDevices && navigator.mediaDevices.getUserMedia
    );

    /* Choice groups: value comes from the checked radio in each fieldset. */
    var groups = {};
    qsa("[data-choice-group]", root).forEach(function (group) {
      groups[group.getAttribute("data-choice-group")] = group;
    });

    function optionsIn(group) {
      return group ? qsa("[data-choice-option]", group) : [];
    }

    function valueOf(key) {
      var group = groups[key];
      if (!group) return null;
      var checked = group.querySelector("[data-choice-input]:checked");
      return checked ? checked.value : null;
    }

    function reflectGroup(group) {
      optionsIn(group).forEach(function (option) {
        var input = option.querySelector("[data-choice-input]");
        var on = Boolean(input && input.checked);
        var active = option.getAttribute("data-active-class");
        var idle = option.getAttribute("data-idle-class");
        if (active && idle) option.className = on ? active : idle;

        var dot = option.querySelector("[data-choice-dot]");
        if (dot) {
          var dotActive = dot.getAttribute("data-active-class");
          var dotIdle = dot.getAttribute("data-idle-class");
          if (dotActive && dotIdle) dot.className = on ? dotActive : dotIdle;
        }
        var inner = option.querySelector("[data-choice-dot-inner]");
        if (inner) inner.classList.toggle("hidden", !on);
      });
    }

    function setValue(key, value) {
      var group = groups[key];
      if (!group) return;
      var options = optionsIn(group);
      for (var i = 0; i < options.length; i++) {
        if (options[i].getAttribute("data-value") === value) {
          var input = options[i].querySelector("[data-choice-input]");
          if (input && !input.checked) {
            input.checked = true;
            reflectGroup(group);
          }
          return;
        }
      }
    }

    /* A disabled option keeps its disabled styling even when the active/idle
       classes are swapped, so the extra classes are appended to both. */
    function disableOption(key, value) {
      var group = groups[key];
      if (!group) return;
      var options = optionsIn(group);
      for (var i = 0; i < options.length; i++) {
        if (options[i].getAttribute("data-value") === value) {
          var option = options[i];
          var input = option.querySelector("[data-choice-input]");
          if (input) input.disabled = true;
          ["data-active-class", "data-idle-class"].forEach(function (attr) {
            var current = option.getAttribute(attr);
            if (current && current.indexOf("opacity-40") === -1) {
              option.setAttribute(attr, current + " opacity-40 cursor-not-allowed");
            }
          });
          reflectGroup(group);
          return;
        }
      }
    }

    /* Switches (hide judgment, camera, recording consent). */
    var switches = {};
    qsa("[data-switch]", root).forEach(function (node) {
      switches[node.getAttribute("data-switch")] = node;
      node.addEventListener("click", function () {
        setSwitch(node, !switchOn(node));
        updateSummary();
      });
    });

    function switchOn(node) {
      return Boolean(node) && node.getAttribute("aria-checked") === "true";
    }

    function setSwitch(node, on) {
      if (!node) return;
      node.setAttribute("aria-checked", on ? "true" : "false");
      var active = node.getAttribute("data-active-class");
      var idle = node.getAttribute("data-idle-class");
      if (active && idle) node.className = on ? active : idle;
      var knob = node.querySelector("[data-switch-knob]");
      if (knob) {
        knob.classList.toggle("translate-x-[1.4rem]", on);
        knob.classList.toggle("translate-x-[0.2rem]", !on);
      }
    }

    /* Summary. */
    function setItem(name, on) {
      var li = root.querySelector('[data-summary-item="' + name + '"]');
      if (li) li.classList.toggle("hidden", !on);
    }

    function updateSummary() {
      var role = valueOf("role");
      var ai = valueOf("ai");
      var difficulty = valueOf("difficulty");
      var mode = valueOf("mode");
      var duration = parseInt(valueOf("duration"), 10);
      if (isNaN(duration)) duration = 10;
      var hide = switchOn(switches.hideJudgment);
      var cameraOn = switchOn(switches.cameraEnabled);

      var roleLabel = roleLabels[role] || role || "";
      var aiLabel = aiRoleLabels[ai] || ai || "";
      var modeLabel = modeLabels[mode] || mode || "";
      var durationLabel = duration === 0 ? "unlimited practice" : duration + " minutes";

      var sentence = root.querySelector("[data-summary-sentence]");
      if (sentence) {
        sentence.innerHTML =
          "You appear as <strong class=\"font-semibold\">" +
          esc(roleLabel) +
          "</strong> before <strong class=\"font-semibold\">" +
          esc(aiLabel) +
          "</strong> at <strong class=\"font-semibold\">" +
          esc(difficulty) +
          "</strong> difficulty, in <strong class=\"font-semibold\">" +
          esc(modeLabel) +
          "</strong>, for <strong class=\"font-semibold\">" +
          esc(durationLabel) +
          "</strong>.";
      }

      setItem("typed", mode === "text");
      setItem("spoken", mode !== "text");
      setItem("camera", mode === "voice-camera" && cameraOn);
      setItem("judgment-hidden", hide);
      setItem("judgment-visible", !hide);
    }

    /* Mode reveals the camera conditions only for voice-camera. */
    function applyMode() {
      var mode = valueOf("mode");
      var box = root.querySelector("[data-camera-conditions]");
      if (box) box.classList.toggle("hidden", mode !== "voice-camera");
    }

    /* Support detection — mirror the component's fallbacks. */
    if (!voiceSupported) {
      var notice = root.querySelector("[data-voice-notice]");
      if (notice) notice.classList.remove("hidden");
      disableOption("mode", "voice");
      disableOption("mode", "voice-camera");
      if (valueOf("mode") !== "text") setValue("mode", "text");
    } else if (!cameraSupported) {
      disableOption("mode", "voice-camera");
      if (valueOf("mode") === "voice-camera") setValue("mode", "voice");
    }

    /* Wire the group changes. */
    Object.keys(groups).forEach(function (key) {
      groups[key].addEventListener("change", function () {
        reflectGroup(groups[key]);
        if (key === "mode") applyMode();
        updateSummary();
      });
    });

    /* Initial paint. */
    Object.keys(groups).forEach(function (key) {
      reflectGroup(groups[key]);
    });
    applyMode();
    updateSummary();

    /* Entry. */
    var enterButton = root.querySelector("[data-practice-enter]");
    var enterLabel = root.querySelector("[data-enter-label]");
    var errorBox = root.querySelector("[data-practice-error]");
    var errorText = root.querySelector("[data-practice-error-text]");

    function setSubmitting(on) {
      if (enterButton) enterButton.disabled = on;
      if (enterLabel) enterLabel.textContent = on ? "Opening the courtroom…" : "Enter Courtroom";
    }

    function setError(message) {
      if (errorText) errorText.textContent = message || "";
      if (errorBox) errorBox.classList.toggle("hidden", !message);
    }

    function enter() {
      setError(null);
      var mode = valueOf("mode");
      var config = {
        caseSlug: state.slug,
        userRole: valueOf("role"),
        aiRole: valueOf("ai"),
        difficulty: valueOf("difficulty"),
        hideJudgment: switchOn(switches.hideJudgment),
        durationMinutes: parseInt(valueOf("duration"), 10),
        mode: mode,
        cameraEnabled: mode === "voice-camera" && switchOn(switches.cameraEnabled),
        recordingConsent: mode === "voice-camera" && switchOn(switches.recordingConsent),
      };

      if (state.signedIn) {
        setSubmitting(true);
        window.benchroom
          .api("/api/sessions", { method: "POST", body: JSON.stringify(config) })
          .then(function (payload) {
            if (!payload || !payload.session || !payload.session.id) {
              throw new Error(
                (payload && payload.error) ||
                  "The courtroom could not be opened. Please try again."
              );
            }
            window.location.href =
              "/courtroom?session=" + encodeURIComponent(payload.session.id);
          })
          .catch(function (err) {
            setError((err && err.message) || "The courtroom could not be opened.");
            setSubmitting(false);
          });
        return;
      }

      var params = new URLSearchParams();
      params.set("case", config.caseSlug);
      params.set("role", config.userRole);
      params.set("ai", config.aiRole);
      params.set("difficulty", config.difficulty);
      params.set("mode", config.mode);
      params.set("duration", String(config.durationMinutes));
      params.set("hide", config.hideJudgment ? "1" : "0");
      params.set("camera", config.cameraEnabled ? "1" : "0");
      window.location.href = "/courtroom?" + params.toString();
    }

    if (enterButton) {
      enterButton.addEventListener("click", enter);
    }
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    if (document.querySelector("[data-picker-root]")) initPicker();
    if (document.querySelector("[data-practice-root]")) initSetup();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
