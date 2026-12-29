/* Benchroom — landing page interactions.
 *
 * Loaded only on the home page (see `pages/home.html`). Adds the cursor-led
 * polish on top of the server-rendered markup:
 *   - a cursor spotlight on the feature and step cards
 *   - a gentle 3D tilt on the hero preview and the spotlight cards
 *   - magnetic pull on the primary buttons
 *   - numbers that count up when their band scrolls into view
 *
 * Nothing here is required to read the page: with no JavaScript, or with
 * reduced motion, or on a touch pointer, the static markup and the final
 * counter values are shown as-is.
 */
(function () {
  "use strict";

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var pointerQuery = window.matchMedia("(pointer: fine)");
  var reduced = motionQuery.matches;
  var finePointer = pointerQuery.matches;

  var RAF =
    window.requestAnimationFrame ||
    function (fn) {
      return window.setTimeout(fn, 16);
    };

  /* ------------------------------------------------------------------ */
  /* Cursor spotlight                                                    */
  /* ------------------------------------------------------------------ */

  function initSpotlights() {
    if (!finePointer) return;

    qsa("[data-lp-spot]").forEach(function (el) {
      var frame = 0;
      var px = 0;
      var py = 0;

      function paint() {
        frame = 0;
        el.style.setProperty("--lp-mx", px + "px");
        el.style.setProperty("--lp-my", py + "px");
      }

      el.addEventListener(
        "pointermove",
        function (event) {
          var rect = el.getBoundingClientRect();
          px = event.clientX - rect.left;
          py = event.clientY - rect.top;
          if (!frame) frame = RAF(paint);
        },
        { passive: true },
      );
    });
  }

  /* ------------------------------------------------------------------ */
  /* 3D tilt                                                             */
  /* ------------------------------------------------------------------ */

  function initTilt() {
    if (reduced || !finePointer) return;

    qsa("[data-lp-tilt]").forEach(function (el) {
      var max = parseFloat(el.getAttribute("data-lp-tilt")) || 7;
      var frame = 0;
      var rx = 0;
      var ry = 0;

      function paint() {
        frame = 0;
        el.style.transform =
          "perspective(1100px) rotateX(" +
          rx.toFixed(2) +
          "deg) rotateY(" +
          ry.toFixed(2) +
          "deg)";
      }

      el.addEventListener(
        "pointermove",
        function (event) {
          var rect = el.getBoundingClientRect();
          var dx = (event.clientX - rect.left) / rect.width - 0.5;
          var dy = (event.clientY - rect.top) / rect.height - 0.5;
          ry = dx * max;
          rx = -dy * max;
          if (!frame) frame = RAF(paint);
        },
        { passive: true },
      );

      el.addEventListener("pointerleave", function () {
        rx = 0;
        ry = 0;
        el.style.transform = "";
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Magnetic buttons                                                    */
  /* ------------------------------------------------------------------ */

  function initMagnetic() {
    if (reduced || !finePointer) return;

    qsa("[data-lp-magnetic]").forEach(function (el) {
      var strength = parseFloat(el.getAttribute("data-lp-magnetic")) || 0.32;
      var frame = 0;
      var dx = 0;
      var dy = 0;

      el.style.transition = "transform 0.35s var(--ease-out-soft)";

      function paint() {
        frame = 0;
        el.style.transform =
          "translate3d(" + dx.toFixed(2) + "px," + dy.toFixed(2) + "px,0)";
      }

      el.addEventListener(
        "pointermove",
        function (event) {
          var rect = el.getBoundingClientRect();
          dx = (event.clientX - (rect.left + rect.width / 2)) * strength;
          dy = (event.clientY - (rect.top + rect.height / 2)) * strength;
          if (!frame) frame = RAF(paint);
        },
        { passive: true },
      );

      el.addEventListener("pointerleave", function () {
        dx = 0;
        dy = 0;
        if (!frame) frame = RAF(paint);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Count-up numbers                                                    */
  /* ------------------------------------------------------------------ */

  function formatNumber(value) {
    return value.toLocaleString("en-IN");
  }

  function initCounters() {
    var nodes = qsa("[data-lp-count]");
    if (!nodes.length) return;

    function settle(el) {
      var target = parseFloat(el.getAttribute("data-lp-count")) || 0;
      el.textContent = formatNumber(target);
    }

    if (reduced || typeof IntersectionObserver === "undefined") {
      nodes.forEach(settle);
      return;
    }

    function run(el) {
      var target = parseFloat(el.getAttribute("data-lp-count")) || 0;
      var start = null;
      var duration = 1400;

      function step(now) {
        if (start === null) start = now;
        var progress = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = formatNumber(Math.round(target * eased));
        if (progress < 1) RAF(step);
        else el.textContent = formatNumber(target);
      }

      RAF(step);
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          run(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.4 },
    );

    nodes.forEach(function (el) {
      el.textContent = "0";
      observer.observe(el);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Live 1v1 presence                                                   */
  /* ------------------------------------------------------------------ */

  /* The "Live 1v1" button carries a blinking red dot, and the hero preview
     shows a strip, only while at least one two-counsel moot is running. The
     count comes from a small polling endpoint; with no JavaScript the dot and
     the strip simply stay hidden. */
  function initLivePresence() {
    var dot = document.querySelector("[data-live-dot]");
    var strip = document.querySelector("[data-live-now]");
    var countText = document.querySelector("[data-live-count-text]");
    if (!dot && !strip) return;

    var timer = null;
    var busy = false;

    function apply(count) {
      var live = count > 0;
      if (dot) dot.hidden = !live;
      if (strip) strip.hidden = !live;
      if (live && countText) {
        countText.textContent =
          count === 1
            ? "1 live 1v1 in progress now"
            : count + " live 1v1s in progress now";
      }
    }

    async function poll() {
      if (busy) return;
      busy = true;
      try {
        var res = await fetch("/api/live/presence", { cache: "no-store" });
        if (res.ok) {
          var data = await res.json();
          apply(Number(data && data.live) || 0);
        }
      } catch (e) {
        /* stay quiet — the indicator simply does not appear */
      } finally {
        busy = false;
      }
      timer = window.setTimeout(poll, 10000);
    }

    poll();

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible") return;
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
      poll();
    });
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    initSpotlights();
    initTilt();
    initMagnetic();
    initCounters();
    initLivePresence();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
