/* Benchroom — behaviour for the account page.
 *
 * Ports the client behaviour that used to live in
 * src/components/account/AccountSettings.tsx:
 *   - saving the display name (PATCH /api/auth/me)
 *   - saving practice preferences, one key at a time (PATCH /api/auth/me)
 *   - clearing practice history (DELETE /api/account/history)
 *   - deleting the account (DELETE /api/account)
 *
 * Sign out and the theme choice are handled by app.js, which is loaded on every
 * page; this file does not duplicate them.
 *
 * Plain ES5-ish IIFE, no build step, no dependencies.
 */
(function () {
  "use strict";

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  var api = window.benchroom && window.benchroom.api;

  /* ------------------------------------------------------------------ */
  /* Global error notice                                                 */
  /* ------------------------------------------------------------------ */

  var errorWrap = document.querySelector("[data-account-error]");
  var errorText = document.querySelector("[data-account-error-text]");

  function showError(message) {
    if (!errorWrap || !errorText) return;
    errorText.textContent = message || "Something went wrong. Please try again.";
    errorWrap.hidden = false;
  }

  function clearError() {
    if (!errorWrap) return;
    errorWrap.hidden = true;
    if (errorText) errorText.textContent = "";
  }

  /* ------------------------------------------------------------------ */
  /* Display name                                                        */
  /* ------------------------------------------------------------------ */

  function initName() {
    var form = document.querySelector("[data-account-name-form]");
    if (!form) return;

    var input = form.querySelector("[data-account-name]");
    var submit = form.querySelector("[data-account-name-submit]");
    var saved = document.querySelector("[data-account-name-saved]");
    if (!input || !submit) return;

    var original = input.value;
    var label = submit.textContent;
    var saving = false;

    function refresh() {
      var unchanged = input.value.trim() === original;
      submit.disabled = saving || unchanged;
    }

    function hideSaved() {
      if (saved) saved.hidden = true;
    }

    input.addEventListener("input", function () {
      hideSaved();
      refresh();
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (saving) return;

      saving = true;
      clearError();
      hideSaved();
      submit.textContent = "Saving…";
      refresh();

      api("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ name: input.value.trim() }),
      })
        .then(function () {
          original = input.value.trim();
          input.value = original;
          if (saved) saved.hidden = false;
        })
        .catch(function (err) {
          showError(err && err.message ? err.message : "That change could not be saved.");
        })
        .then(function () {
          saving = false;
          submit.textContent = label;
          refresh();
        });
    });

    refresh();
  }

  /* ------------------------------------------------------------------ */
  /* Practice preferences                                                */
  /* ------------------------------------------------------------------ */

  function syncChoiceGroup(fieldset) {
    qsa("[data-choice-card]", fieldset).forEach(function (card) {
      var radio = card.querySelector("[data-pref-radio]");
      var dot = card.querySelector("[data-choice-dot]");
      var fill = card.querySelector("[data-choice-fill]");
      var selected = !!(radio && radio.checked);

      card.classList.toggle("border-[color-mix(in_oklab,var(--accent)_52%,transparent)]", selected);
      card.classList.toggle("bg-[var(--accent-soft)]", selected);
      card.classList.toggle("border-hairline", !selected);
      card.classList.toggle("bg-[var(--surface-glass-subtle)]", !selected);
      card.classList.toggle("hover:border-hairline-strong", !selected);

      if (dot) {
        dot.classList.toggle("border-[var(--accent)]", selected);
        dot.classList.toggle("border-hairline-strong", !selected);
      }
      if (fill) fill.classList.toggle("hidden", !selected);
    });
  }

  function syncSwitch(node, checked) {
    var knob = node.querySelector("[data-switch-knob]");
    node.setAttribute("aria-checked", checked ? "true" : "false");
    node.classList.toggle("border-transparent", checked);
    node.classList.toggle("bg-[var(--accent)]", checked);
    node.classList.toggle("border-hairline", !checked);
    node.classList.toggle("bg-[var(--surface-sunken)]", !checked);
    if (knob) {
      knob.classList.toggle("translate-x-[1.4rem]", checked);
      knob.classList.toggle("translate-x-[0.2rem]", !checked);
    }
  }

  function initPreferences() {
    var groups = qsa("[data-pref-group]");
    var switches = qsa("[data-pref-switch]");
    if (!groups.length && !switches.length) return;

    var saving = document.querySelector("[data-prefs-saving]");
    var saved = document.querySelector("[data-prefs-saved]");

    function save(next) {
      clearError();
      if (saved) saved.hidden = true;
      if (saving) saving.hidden = false;

      api("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ preferences: next }),
      })
        .then(function () {
          if (saved) saved.hidden = false;
        })
        .catch(function (err) {
          showError(
            err && err.message ? err.message : "That preference could not be saved."
          );
        })
        .then(function () {
          if (saving) saving.hidden = true;
        });
    }

    groups.forEach(function (group) {
      group.addEventListener("change", function (event) {
        var radio = event.target.closest ? event.target.closest("[data-pref-radio]") : null;
        if (!radio) return;
        syncChoiceGroup(group);
        var name = radio.getAttribute("data-pref-name");
        var value = radio.getAttribute("data-pref-value");
        if (!name) return;
        var patch = {};
        patch[name] = value;
        save(patch);
      });
    });

    switches.forEach(function (node) {
      node.addEventListener("click", function () {
        var name = node.getAttribute("data-pref-switch");
        var checked = node.getAttribute("aria-checked") !== "true";
        syncSwitch(node, checked);
        if (!name) return;
        var patch = {};
        patch[name] = checked;
        save(patch);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Confirmation modal + data controls                                  */
  /* ------------------------------------------------------------------ */

  var COPY = {
    history: {
      title: "Clear your practice history?",
      description:
        "Every session, transcript and scorecard will be removed. Your account, bookmarks and preferences stay.",
      body: "You will keep your account and can start a fresh history immediately.",
      confirm: "Clear history",
    },
    account: {
      title: "Delete your account?",
      description:
        "Your account, sessions, transcripts, scorecards and bookmarks will all be permanently removed. This cannot be undone.",
      body: "If you only want a fresh start, clear your history instead.",
      confirm: "Delete everything",
    },
  };

  function initDataControls() {
    var modal = document.querySelector("[data-account-modal]");
    var clearButton = document.querySelector("[data-account-clear-history]");
    var deleteButton = document.querySelector("[data-account-delete]");
    if (!clearButton && !deleteButton) return;

    var titleEl = document.querySelector("[data-account-modal-title]");
    var descriptionEl = document.querySelector("[data-account-modal-description]");
    var bodyEl = document.querySelector("[data-account-modal-body]");
    var confirmButton = document.querySelector("[data-account-modal-confirm]");
    var cancelButton = document.querySelector("[data-account-modal-cancel]");

    var mode = null;
    var busy = false;

    function close() {
      if (busy) return;
      mode = null;
      if (modal) modal.hidden = true;
    }

    function open(next) {
      mode = next;
      var copy = COPY[next];
      if (titleEl) titleEl.textContent = copy.title;
      if (descriptionEl) descriptionEl.textContent = copy.description;
      if (bodyEl) bodyEl.textContent = copy.body;
      if (confirmButton) {
        confirmButton.textContent = copy.confirm;
        confirmButton.disabled = false;
      }
      if (cancelButton) cancelButton.disabled = false;
      if (modal) modal.hidden = false;
    }

    function runConfirmed() {
      if (!mode || busy) return;
      busy = true;
      clearError();
      if (confirmButton) {
        confirmButton.textContent = "Working…";
        confirmButton.disabled = true;
      }
      if (cancelButton) cancelButton.disabled = true;

      var request =
        mode === "history"
          ? api("/api/account/history", { method: "DELETE" }).then(function () {
              window.location.reload();
            })
          : api("/api/account", { method: "DELETE" }).then(function () {
              window.location.href = "/";
            });

      request
        .catch(function (err) {
          showError(
            err && err.message
              ? err.message
              : mode === "history"
                ? "Your history could not be cleared."
                : "Your account could not be deleted."
          );
        })
        .then(function () {
          busy = false;
          if (cancelButton) cancelButton.disabled = false;
          close();
        });
    }

    if (clearButton) {
      clearButton.addEventListener("click", function () {
        open("history");
      });
    }
    if (deleteButton) {
      deleteButton.addEventListener("click", function () {
        open("account");
      });
    }
    if (confirmButton) confirmButton.addEventListener("click", runConfirmed);
    if (cancelButton) cancelButton.addEventListener("click", close);

    document.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest("[data-account-modal-close]")) {
        close();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    initName();
    initPreferences();
    initDataControls();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
