/* Benchroom — auth forms (sign in, sign up, password reset).
 *
 * Ports the client behaviour that used to live in `SignInForm.tsx`,
 * `SignUpForm.tsx` and `ResetFlow.tsx`: validate the fields, submit to
 * `/api/auth/*`, show the server's message on failure, and move to the `next`
 * path on success. Everything degrades gracefully — with no JavaScript the
 * forms still post nowhere useful, so the server-rendered links (Google,
 * "Forgot your password?", the alternate form) stay plain anchors.
 */
(function () {
  "use strict";

  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function defaultNext(value) {
    return value && value.indexOf("/") === 0 && value.indexOf("//") !== 0 ? value : "/dashboard";
  }

  /* Mirrors `checkPasswordStrength` on the server so the first complaint is
     the same whether it is caught here or in the API. */
  function passwordProblems(password) {
    var problems = [];
    if (password.length < 8) problems.push("Use at least 8 characters.");
    if (!/[a-zA-Z]/.test(password)) problems.push("Include at least one letter.");
    if (!/[0-9]/.test(password)) problems.push("Include at least one number.");
    if (password.length > 200) problems.push("Passwords must be under 200 characters.");
    return problems;
  }

  function showError(form, message) {
    var box = qs("[data-form-error]", form);
    var text = qs("[data-error-text]", form);
    if (!box || !text) return;
    text.textContent = message || "";
    box.hidden = !message;
  }

  function setBusy(form, busy) {
    var button = qs("[data-submit]", form);
    if (!button) return;
    button.disabled = busy;
    var label = qs("[data-submit-label]", form);
    if (label) {
      var next = busy ? button.getAttribute("data-busy") : button.getAttribute("data-idle");
      if (next) label.textContent = next;
    }
  }

  function focusFirst(form) {
    var field = qs("input, textarea, select", form);
    if (field) field.focus();
  }

  function api(path, init) {
    return window.benchroom.api(path, init);
  }

  /* ------------------------------------------------------------------ */
  /* Sign in                                                            */
  /* ------------------------------------------------------------------ */

  function initSignIn(form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      showError(form, null);

      var email = (qs("#email", form) || {}).value || "";
      var password = (qs("#password", form) || {}).value || "";
      email = email.trim();

      if (!email || !password) {
        showError(form, "Enter your email address and password.");
        focusFirst(form);
        return;
      }
      if (!EMAIL_RE.test(email)) {
        showError(form, "That does not look like a valid email address.");
        focusFirst(form);
        return;
      }

      setBusy(form, true);
      try {
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: email, password: password }),
        });
        window.location.href = defaultNext(form.getAttribute("data-next"));
      } catch (err) {
        showError(form, (err && err.message) || "Sign in failed. Please try again.");
        setBusy(form, false);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Sign up                                                            */
  /* ------------------------------------------------------------------ */

  function initSignUp(form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      showError(form, null);

      var name = ((qs("#name", form) || {}).value || "").trim();
      var email = ((qs("#email", form) || {}).value || "").trim();
      var password = (qs("#password", form) || {}).value || "";

      if (!name) {
        showError(form, "Enter your name.");
        focusFirst(form);
        return;
      }
      if (!EMAIL_RE.test(email)) {
        showError(form, "That does not look like a valid email address.");
        focusFirst(form);
        return;
      }
      var problems = passwordProblems(password);
      if (problems.length) {
        showError(form, problems.join(" "));
        focusFirst(form);
        return;
      }

      setBusy(form, true);
      try {
        await api("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({ name: name, email: email, password: password }),
        });
        window.location.href = defaultNext(form.getAttribute("data-next"));
      } catch (err) {
        showError(form, (err && err.message) || "Your account could not be created. Please try again.");
        setBusy(form, false);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Reset — request a link                                             */
  /* ------------------------------------------------------------------ */

  function initResetRequest(form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      showError(form, null);

      var email = ((qs("#email", form) || {}).value || "").trim();
      if (!EMAIL_RE.test(email)) {
        showError(form, "That does not look like a valid email address.");
        focusFirst(form);
        return;
      }

      setBusy(form, true);
      try {
        var data = await api("/api/auth/reset", {
          method: "POST",
          body: JSON.stringify({ email: email }),
        });
        renderResetResult(form, data || {});
      } catch (err) {
        showError(form, (err && err.message) || "That request could not be processed.");
        setBusy(form, false);
      }
    });
  }

  function renderResetResult(form, data) {
    var step = qs("[data-reset-request-step]");
    var result = qs("[data-reset-request-result]");
    if (step) step.hidden = true;
    if (!result) return;
    result.hidden = false;

    var message = qs("[data-reset-message]", result);
    if (message) {
      message.textContent =
        data.message || "If an account exists, a reset link has been created.";
    }

    var noticeBox = qs("[data-reset-notice]", result);
    var noticeText = qs("[data-reset-notice-text]", result);
    if (noticeBox) {
      noticeBox.hidden = !data.notice;
      if (noticeText) noticeText.textContent = data.notice || "";
    }

    var linkBox = qs("[data-reset-link-box]", result);
    var link = qs("[data-reset-link]", result);
    if (linkBox && link) {
      if (data.resetLink) {
        linkBox.hidden = false;
        link.href = data.resetLink;
        link.textContent = data.resetLink;
      } else {
        linkBox.hidden = true;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Reset — set a new password                                         */
  /* ------------------------------------------------------------------ */

  function initResetConfirm(form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      showError(form, null);

      var password = (qs("#password", form) || {}).value || "";
      var problems = passwordProblems(password);
      if (problems.length) {
        showError(form, problems.join(" "));
        focusFirst(form);
        return;
      }

      setBusy(form, true);
      try {
        var data = await api("/api/auth/reset", {
          method: "PUT",
          body: JSON.stringify({
            token: form.getAttribute("data-token"),
            password: password,
          }),
        });
        if (!data || !data.updated) {
          throw new Error("That reset link is invalid or has expired.");
        }
        var step = qs("[data-reset-confirm-step]");
        var done = qs("[data-reset-confirm-done]");
        if (step) step.hidden = true;
        if (done) done.hidden = false;
        window.setTimeout(function () {
          window.location.href = "/signin";
        }, 1200);
      } catch (err) {
        showError(form, (err && err.message) || "The password could not be updated.");
        setBusy(form, false);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Google button                                                      */
  /* ------------------------------------------------------------------ */

  function syncGoogle() {
    var form = qs("[data-google]") && (qs("#signin-form") || qs("#signup-form"));
    if (!form) return;
    var next = defaultNext(form.getAttribute("data-next"));
    document.querySelectorAll("[data-google]").forEach(function (link) {
      link.setAttribute("href", "/api/auth/google?next=" + encodeURIComponent(next));
    });
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    var signin = qs("#signin-form");
    if (signin) initSignIn(signin);

    var signup = qs("#signup-form");
    if (signup) initSignUp(signup);

    var resetRequest = qs("#reset-request-form");
    if (resetRequest) initResetRequest(resetRequest);

    var resetConfirm = qs("#reset-confirm-form");
    if (resetConfirm) initResetConfirm(resetConfirm);

    syncGoogle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
