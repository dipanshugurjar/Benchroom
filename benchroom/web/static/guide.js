/* Benchroom — the first-run guide.
 *
 * Shown once on the dashboard, then replayable from the "How to use" control.
 * It walks a new advocate, step by step, from "here is your dashboard" to
 * "start your first moot", spotlighting the control each step talks about.
 *
 * The steps are data: an optional selector to spotlight, plus the copy. When a
 * selector is absent — or matches something hidden, such as the desktop nav on
 * a phone — the step falls back to a centred card on a full dim, so the guide
 * always reads.
 */
(function () {
  "use strict";

  var root = document.querySelector("[data-guide-root]");
  if (!root) return;

  var holes = root.querySelector("[data-guide-holes]");
  var ring = root.querySelector("[data-guide-ring]");
  var card = root.querySelector("[data-guide-card]");
  var eyebrowEl = root.querySelector("[data-guide-eyebrow]");
  var titleEl = root.querySelector("[data-guide-title]");
  var bodyEl = root.querySelector("[data-guide-body]");
  var progressEl = root.querySelector("[data-guide-progress]");
  var counterEl = root.querySelector("[data-guide-counter]");
  var backBtn = root.querySelector("[data-guide-back]");
  var nextBtn = root.querySelector("[data-guide-next]");
  var skipBtn = root.querySelector("[data-guide-skip]");
  var closeBtn = root.querySelector("[data-guide-close]");
  var ctaLink = root.querySelector("[data-guide-cta]");

  var PANELS = {
    top: holes.querySelector('[data-guide-panel="top"]'),
    bottom: holes.querySelector('[data-guide-panel="bottom"]'),
    left: holes.querySelector('[data-guide-panel="left"]'),
    right: holes.querySelector('[data-guide-panel="right"]'),
  };

  var NAV = 'nav[aria-label="Primary"] ';
  var STORE_KEY = root.getAttribute("data-guide-key") || "benchroom-guide-v1";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* A page may ship its own steps as JSON; otherwise the dashboard tour below
     is used. This lets one script drive a different tour per page. */
  function readSteps() {
    var el = document.querySelector("script[data-guide-steps]");
    if (!el) return null;
    try {
      var data = JSON.parse(el.textContent || el.innerHTML);
      if (Array.isArray(data) && data.length) return data;
    } catch (e) {
      /* malformed JSON — fall back to the built-in steps */
    }
    return null;
  }

  var DEFAULT_STEPS = [
    {
      tag: "Welcome",
      title: "Welcome to Benchroom",
      body:
        "This is your dashboard. In under a minute you'll see how a moot works — and how to argue your first one. Move with the arrow keys, or use the buttons below.",
      target: null,
    },
    {
      tag: "Dashboard",
      title: "Your command centre",
      body:
        "Everything you practise is collected here, so you can watch your advocacy improve over time.",
      target: '[data-guide="welcome"]',
    },
    {
      tag: "Start",
      title: "Start a moot here",
      body:
        "Press Start New Moot to begin. You'll pick a landmark judgment, choose which side you argue, and set the AI opponent and difficulty.",
      target: '[data-guide="start"]',
    },
    {
      tag: "Scorecard",
      title: "Your numbers",
      body:
        "After each moot you're scored against the Benchroom criteria. Your average score, best score, total practice time, cases completed and bookmarks update here.",
      target: '[data-guide="stats"]',
    },
    {
      tag: "Improve",
      title: "See where to improve",
      body:
        "The chart tracks your scores over time, and \u201cAreas for improvement\u201d highlights the criteria you score lowest on — so you know exactly what to work on next.",
      target: '[data-guide="insight"]',
    },
    {
      tag: "History",
      title: "Every moot, kept",
      body:
        "Each session is saved with its full transcript and scorecard. Resume an unfinished moot, revisit a scorecard, or argue a case again.",
      target: '[data-guide="history"]',
    },
    {
      tag: "Library",
      title: "Pick from the case library",
      body:
        "Browse landmark Indian judgments by practice area and difficulty, and bookmark the ones you want to argue.",
      target: NAV + 'a[href="/cases"]',
    },
    {
      tag: "Live",
      title: "Argue against a person",
      body:
        "When you're ready, Live 1v1 seats you opposite another counsel in real time — with video, and a judge in the room.",
      target: NAV + 'a[href="/live"]',
    },
    {
      tag: "Ready",
      title: "That's the tour",
      body:
        "You're set for your first moot. Pick a case and start arguing — you can replay this guide any time from \u201cHow to use\u201d.",
      target: null,
    },
  ];

  var STEPS = readSteps() || DEFAULT_STEPS;

  var index = 0;
  var open = false;
  var raf = 0;

  /* ---------------------------------------------------------------- */
  /* Persistence                                                       */
  /* ---------------------------------------------------------------- */

  function seen() {
    try {
      return window.localStorage.getItem(STORE_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function markSeen() {
    try {
      window.localStorage.setItem(STORE_KEY, "1");
    } catch (e) {
      /* private browsing — the guide simply shows again next visit */
    }
  }

  /* ---------------------------------------------------------------- */
  /* Geometry                                                          */
  /* ---------------------------------------------------------------- */

  function clampRect(rect) {
    var margin = 8;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var left = Math.max(margin, rect.left);
    var top = Math.max(margin, rect.top);
    var right = Math.min(vw - margin, rect.right);
    var bottom = Math.min(vh - margin, rect.bottom);
    if (right - left < 8) right = Math.min(vw - margin, left + 8);
    if (bottom - top < 8) bottom = Math.min(vh - margin, top + 8);
    return {
      left: left,
      top: top,
      right: right,
      bottom: bottom,
      width: right - left,
      height: bottom - top,
    };
  }

  function targetRect(selector) {
    if (!selector) return null;
    var el = document.querySelector(selector);
    if (!el || el.closest("[hidden]")) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return clampRect(r);
  }

  function ensureVisible(el) {
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight;
    if (r.top < 96 || r.bottom > vh - 24) {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    }
  }

  function setPanel(panel, box) {
    if (!panel) return;
    panel.style.top = box.top + "px";
    panel.style.left = box.left + "px";
    panel.style.width = box.width + "px";
    panel.style.height = box.height + "px";
  }

  function placeCard(rect) {
    var margin = 12;
    var gap = 16;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var cw = card.offsetWidth;
    var ch = card.offsetHeight;
    var top;
    var left;

    if (rect) {
      if (rect.bottom + gap + ch + margin <= vh) {
        top = rect.bottom + gap;
      } else if (rect.top - gap - ch - margin >= 0) {
        top = rect.top - gap - ch;
      } else {
        top = Math.max(margin, vh - ch - margin);
      }
      left = rect.left + rect.width / 2 - cw / 2;
      left = Math.max(margin, Math.min(left, vw - cw - margin));
    } else {
      top = Math.max(margin, (vh - ch) / 2);
      left = Math.max(margin, (vw - cw) / 2);
    }

    card.style.top = top + "px";
    card.style.left = left + "px";
  }

  function layout() {
    raf = 0;
    if (!open) return;

    var step = STEPS[index];
    var vw = window.innerWidth;
    var vh = window.innerHeight;

    if (step.target) {
      var el = document.querySelector(step.target);
      if (el && el.getBoundingClientRect().width >= 2) ensureVisible(el);
    }

    var rect = targetRect(step.target);

    if (rect) {
      setPanel(PANELS.top, { top: 0, left: 0, width: vw, height: rect.top });
      setPanel(PANELS.bottom, {
        top: rect.bottom,
        left: 0,
        width: vw,
        height: Math.max(0, vh - rect.bottom),
      });
      setPanel(PANELS.left, {
        top: rect.top,
        left: 0,
        width: rect.left,
        height: rect.height,
      });
      setPanel(PANELS.right, {
        top: rect.top,
        left: rect.right,
        width: Math.max(0, vw - rect.right),
        height: rect.height,
      });
      ring.hidden = false;
      ring.style.top = rect.top + "px";
      ring.style.left = rect.left + "px";
      ring.style.width = rect.width + "px";
      ring.style.height = rect.height + "px";
    } else {
      setPanel(PANELS.top, { top: 0, left: 0, width: vw, height: vh });
      setPanel(PANELS.bottom, { top: 0, left: 0, width: 0, height: 0 });
      setPanel(PANELS.left, { top: 0, left: 0, width: 0, height: 0 });
      setPanel(PANELS.right, { top: 0, left: 0, width: 0, height: 0 });
      ring.hidden = true;
    }

    placeCard(rect);
  }

  function requestLayout() {
    if (raf) return;
    raf = window.requestAnimationFrame(layout);
  }

  /* ---------------------------------------------------------------- */
  /* Rendering                                                         */
  /* ---------------------------------------------------------------- */

  function render() {
    var step = STEPS[index];
    eyebrowEl.textContent = step.tag || "Guide";
    titleEl.textContent = step.title;
    bodyEl.textContent = step.body;

    var spans = progressEl.children;
    for (var i = 0; i < spans.length; i++) {
      spans[i].setAttribute(
        "data-state",
        i < index ? "done" : i === index ? "current" : "todo",
      );
    }
    counterEl.textContent = index + 1 + " of " + STEPS.length;

    backBtn.disabled = index === 0;

    var last = index === STEPS.length - 1;
    nextBtn.hidden = last;
    if (ctaLink) ctaLink.hidden = !last;

    requestLayout();
  }

  function go(delta) {
    var next = index + delta;
    if (next < 0) return;
    if (next >= STEPS.length) {
      close();
      return;
    }
    index = next;
    render();
  }

  /* ---------------------------------------------------------------- */
  /* Open / close                                                      */
  /* ---------------------------------------------------------------- */

  function start(at) {
    if (open) {
      index = at || 0;
      render();
      return;
    }

    open = true;
    index = at || 0;

    root.hidden = false;
    root.classList.add("no-anim");
    document.documentElement.classList.add("guide-active");
    render();

    window.requestAnimationFrame(function () {
      root.classList.add("is-open");
      window.requestAnimationFrame(function () {
        root.classList.remove("no-anim");
      });
    });

    window.addEventListener("resize", requestLayout);
    window.addEventListener("scroll", requestLayout, true);

    try {
      card.focus({ preventScroll: true });
    } catch (e) {
      /* older engines ignore the options object */
    }
  }

  function close() {
    if (!open) return;
    open = false;
    markSeen();

    root.classList.remove("is-open");
    document.documentElement.classList.remove("guide-active");
    window.removeEventListener("resize", requestLayout);
    window.removeEventListener("scroll", requestLayout, true);

    window.setTimeout(
      function () {
        if (!open) root.hidden = true;
      },
      reduced ? 0 : 260,
    );
  }

  /* ---------------------------------------------------------------- */
  /* Wiring                                                            */
  /* ---------------------------------------------------------------- */

  for (var s = 0; s < STEPS.length; s++) {
    progressEl.appendChild(document.createElement("span"));
  }

  backBtn.addEventListener("click", function () {
    go(-1);
  });
  nextBtn.addEventListener("click", function () {
    go(1);
  });
  if (skipBtn) skipBtn.addEventListener("click", close);
  if (closeBtn) closeBtn.addEventListener("click", close);
  if (ctaLink) ctaLink.addEventListener("click", close);

  document.addEventListener("keydown", function (event) {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  });

  Array.prototype.slice
    .call(document.querySelectorAll("[data-guide-open]"))
    .forEach(function (el) {
      el.addEventListener("click", function () {
        start(0);
      });
    });

  window.benchroom = window.benchroom || {};
  window.benchroom.guide = {
    open: function () {
      start(0);
    },
  };

  /* First visit: open on its own once the page has settled. */
  if (!seen()) {
    var opener = function () {
      window.setTimeout(function () {
        if (!open) start(0);
      }, 600);
    };
    if (document.readyState === "complete") opener();
    else window.addEventListener("load", opener);
  }
})();
