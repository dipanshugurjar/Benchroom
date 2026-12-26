/* Benchroom — progressive enhancement for the server-rendered pages.
 *
 * Ports the behaviour that used to live in React client components:
 *   - the theme choice (AppProvider + SiteHeader)
 *   - the account and mobile menus
 *   - the scroll-reveal, scroll-progress bar and parallax effects
 *   - sign out
 *
 * Everything degrades gracefully: with no JavaScript the pages still render.
 */
(function () {
  "use strict";

  var THEME_KEY = "benchroom-theme";
  var THEME_ORDER = ["light", "dark", "system"];

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function prefersDark() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function readTheme() {
    try {
      var raw = window.localStorage.getItem(THEME_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") return raw;
    } catch (e) {
      /* private browsing */
    }
    return null;
  }

  function resolveTheme(choice) {
    if (choice === "system") return prefersDark() ? "dark" : "light";
    return choice;
  }

  window.benchroom = {
    /** Fetch JSON, raising a readable Error on a non-2xx response. */
    api: async function (path, init) {
      var res = await fetch(path, {
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        ...(init || {}),
      });
      var data = null;
      try {
        data = await res.json();
      } catch (e) {
        data = null;
      }
      if (!res.ok) {
        var message = (data && data.error) || "Something went wrong. Please try again.";
        var err = new Error(message);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    },
    theme: function () {
      return state.theme;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Theme                                                               */
  /* ------------------------------------------------------------------ */

  var state = { theme: readTheme() || "system" };

  function applyTheme(choice, persist) {
    state.theme = choice;
    var applied = resolveTheme(choice);
    document.documentElement.setAttribute("data-theme", applied);

    if (persist) {
      try {
        window.localStorage.setItem(THEME_KEY, choice);
      } catch (e) {
        /* the choice simply will not persist */
      }
      if (document.body && document.body.dataset.signedIn === "true") {
        fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferences: { theme: choice } }),
        }).catch(function () {});
      }
    }
    reflectTheme();
  }

  function reflectTheme() {
    qsa("[data-theme-value]").forEach(function (node) {
      var on = node.getAttribute("data-theme-value") === state.theme;
      node.setAttribute("aria-checked", on ? "true" : "false");
      var active = node.getAttribute("data-active-class");
      var idle = node.getAttribute("data-idle-class");
      if (active && idle) node.className = on ? active : idle;
    });
    qsa("[data-theme-show]").forEach(function (node) {
      var show = node.getAttribute("data-theme-show") === state.theme;
      node.classList.toggle("hidden", !show);
    });
    qsa("[data-theme-cycle]").forEach(function (node) {
      node.setAttribute("aria-label", "Theme: " + state.theme + ". Switch theme.");
      node.setAttribute("title", "Theme: " + state.theme);
    });
  }

  function initTheme() {
    applyTheme(state.theme, false);

    qsa("[data-theme-value]").forEach(function (node) {
      node.addEventListener("click", function () {
        applyTheme(node.getAttribute("data-theme-value"), true);
      });
    });

    qsa("[data-theme-cycle]").forEach(function (node) {
      node.addEventListener("click", function () {
        var index = THEME_ORDER.indexOf(state.theme);
        var next = THEME_ORDER[(index + 1) % THEME_ORDER.length];
        applyTheme(next, true);
      });
    });

    var query = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () {
      if (state.theme === "system") applyTheme("system", false);
    };
    if (query.addEventListener) query.addEventListener("change", onChange);
    else if (query.addListener) query.addListener(onChange);
  }

  /* ------------------------------------------------------------------ */
  /* Menus                                                               */
  /* ------------------------------------------------------------------ */

  function initMenus() {
    qsa("[data-menu-root]").forEach(function (root) {
      var trigger = root.querySelector("[data-menu-trigger]");
      var panel = root.querySelector("[data-menu-panel]");
      if (!trigger || !panel) return;

      var close = function () {
        panel.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      };
      var open = function () {
        panel.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
      };

      trigger.addEventListener("click", function (event) {
        event.stopPropagation();
        if (panel.hidden) open();
        else close();
      });
      document.addEventListener("mousedown", function (event) {
        if (!panel.hidden && !root.contains(event.target)) close();
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") close();
      });
    });
  }

  function initMobileNav() {
    var toggle = document.querySelector("[data-mobile-toggle]");
    var panel = document.querySelector("[data-mobile-panel]");
    if (!toggle || !panel) return;

    var openIcon = toggle.querySelector('[data-nav-icon="open"]');
    var closeIcon = toggle.querySelector('[data-nav-icon="close"]');

    var setOpen = function (open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      if (openIcon) openIcon.classList.toggle("hidden", open);
      if (closeIcon) closeIcon.classList.toggle("hidden", !open);
    };

    toggle.addEventListener("click", function () {
      setOpen(panel.hidden);
    });
  }

  function initSignOut() {
    qsa("[data-signout]").forEach(function (node) {
      node.addEventListener("click", async function () {
        try {
          await fetch("/api/auth/logout", { method: "POST" });
        } catch (e) {
          /* the cookie is cleared server-side on the next request in any case */
        }
        window.location.href = "/";
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Motion                                                              */
  /* ------------------------------------------------------------------ */

  function initReveal() {
    var nodes = qsa("[data-reveal]");
    if (!nodes.length) return;

    if (typeof IntersectionObserver === "undefined") {
      nodes.forEach(function (node) {
        node.classList.add("is-visible");
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var node = entry.target;
          var repeat = node.getAttribute("data-repeat") === "true";
          if (entry.isIntersecting) {
            var rootTop = (entry.rootBounds && entry.rootBounds.top) || 0;
            node.setAttribute("data-dir", entry.boundingClientRect.top < rootTop ? "up" : "down");
            node.classList.add("is-visible");
            if (!repeat) observer.unobserve(node);
          } else if (repeat) {
            node.classList.remove("is-visible");
          }
        });
      },
      { threshold: 0.2, rootMargin: "0px 0px -6% 0px" },
    );

    nodes.forEach(function (node) {
      observer.observe(node);
    });
  }

  function initScrollProgress() {
    var bar = document.querySelector("[data-scroll-progress]");
    if (!bar) return;

    var frame = 0;
    var max = 0;

    function measure() {
      var doc = document.documentElement;
      max = doc.scrollHeight - doc.clientHeight;
    }
    function update() {
      frame = 0;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = "scaleX(" + p + ")";
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    function remeasure() {
      measure();
      schedule();
    }

    measure();
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
    window.setTimeout(remeasure, 400);
  }

  function initParallax() {
    var nodes = qsa("[data-parallax]");
    if (!nodes.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    nodes.forEach(function (el) {
      var speed = parseFloat(el.getAttribute("data-speed") || "28");
      var frame = 0;
      var centre = 0;

      function measure() {
        var rect = el.getBoundingClientRect();
        centre = rect.top + window.scrollY + rect.height / 2;
      }
      function update() {
        frame = 0;
        var viewport = window.innerHeight || 1;
        var viewportCentre = window.scrollY + viewport / 2;
        var progress = (centre - viewportCentre) / viewport;
        el.style.transform = "translate3d(0, " + (-progress * speed).toFixed(2) + "px, 0)";
      }
      function schedule() {
        if (!frame) frame = window.requestAnimationFrame(update);
      }
      function remeasure() {
        measure();
        schedule();
      }

      measure();
      update();
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", remeasure);
      window.setTimeout(remeasure, 350);
    });
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    initTheme();
    initMenus();
    initMobileNav();
    initSignOut();
    initReveal();
    initScrollProgress();
    initParallax();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
