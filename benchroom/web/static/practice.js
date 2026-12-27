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

  /* ------------------------------------------------------------------ */
  /* Case picker — instant client-side search + category filtering       */
  /*                                                                     */
  /* The full list is rendered on the server, so filtering happens over   */
  /* those rows with no network round-trip — no spinner, no flicker.      */
  /* ------------------------------------------------------------------ */

  function initPicker() {
    var root = document.querySelector("[data-picker-root]");
    if (!root) return;

    var input = root.querySelector("[data-picker-search]");
    var rows = root.querySelector("[data-picker-rows]");
    var empty = root.querySelector("[data-picker-empty]");
    var count = root.querySelector("[data-picker-count]");
    var clear = root.querySelector("[data-picker-clear]");
    var chips = qsa("[data-picker-chip]", root);
    if (!input || !rows) return;

    var activeCategory = "";

    function matches(row, query) {
      var category = row.getAttribute("data-category") || "";
      if (activeCategory && category !== activeCategory) return false;
      if (!query) return true;
      var haystack = row.getAttribute("data-search") || "";
      return haystack.indexOf(query) !== -1;
    }

    function apply() {
      var query = input.value.trim().toLowerCase();
      var visible = 0;
      qsa("[data-picker-row]", rows).forEach(function (row) {
        var show = matches(row, query);
        row.classList.toggle("hidden", !show);
        if (show) visible++;
      });
      var none = visible === 0;
      if (count) count.textContent = pluralise(visible, "case");
      if (empty) empty.classList.toggle("hidden", !none);
      rows.classList.toggle("hidden", none);
    }

    function selectChip(chip) {
      activeCategory = chip.getAttribute("data-category") || "";
      chips.forEach(function (node) {
        node.setAttribute("aria-pressed", node === chip ? "true" : "false");
      });
    }

    input.addEventListener("input", apply);

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        selectChip(chip);
        apply();
      });
    });

    if (clear) {
      clear.addEventListener("click", function () {
        input.value = "";
        if (chips[0]) selectChip(chips[0]);
        apply();
        try {
          input.focus();
        } catch (e) {
          /* focus is best-effort */
        }
      });
    }

    apply();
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
