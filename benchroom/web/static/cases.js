/* Benchroom — client behaviour for the browsing surfaces.
 *
 * Progressive enhancement for the server-rendered pages:
 *   - the case library: live search, area/difficulty filters, sort, "saved"
 *     filter and bookmark toggling
 *   - a single-case page: the bookmark action and the judgment hide switch
 *   - the home hero preview: the case/role switcher and the mic indicator
 *
 * Everything degrades gracefully: with no JavaScript the pages still render and
 * every case is listed.
 */
(function () {
  "use strict";

  var isSignedIn = document.body.getAttribute("data-signed-in") === "true";

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }
  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }
  function pluralise(n, singular) {
    return n + " " + (n === 1 ? singular : singular + "s");
  }
  function parseList(value) {
    return (value || "")
      .split(",")
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean);
  }
  function api(path, init) {
    if (window.benchroom && typeof window.benchroom.api === "function") {
      return window.benchroom.api(path, init);
    }
    return fetch(path, {
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      ...(init || {}),
    }).then(function (res) {
      if (!res.ok) throw new Error("Request failed");
      return res.json();
    });
  }
  function swapClass(node, on) {
    var active = node.getAttribute("data-active-class");
    var idle = node.getAttribute("data-idle-class");
    if (active && idle) node.className = on ? active : idle;
  }

  /* ------------------------------------------------------------------ */
  /* Bookmarks                                                           */
  /* ------------------------------------------------------------------ */

  var bookmarked = {};

  function paintBookmark(btn, on) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");

    var off = qs("[data-bookmark-off]", btn);
    var onEl = qs("[data-bookmark-on]", btn);
    if (off) off.classList.toggle("hidden", on);
    if (onEl) onEl.classList.toggle("hidden", !on);

    var label = qs("[data-bookmark-label]", btn);
    if (label) label.textContent = on ? "Bookmarked" : "Bookmark";

    var glyph = qs("[data-bookmark-glyph]", btn);
    if (glyph) glyph.classList.toggle("text-[var(--accent)]", on);

    if (btn.getAttribute("data-bookmark-style") !== "action") swapClass(btn, on);

    var shortTitle = btn.getAttribute("data-short-title");
    if (shortTitle) {
      btn.setAttribute(
        "aria-label",
        on ? "Remove " + shortTitle + " from bookmarks" : "Bookmark " + shortTitle,
      );
    }
  }

  function paintSlug(slug) {
    qsa('[data-bookmark-toggle][data-slug="' + slug + '"]').forEach(function (btn) {
      paintBookmark(btn, Boolean(bookmarked[slug]));
    });
  }

  function writeBookmark(slug) {
    var next = !bookmarked[slug];
    bookmarked[slug] = next;
    paintSlug(slug);
    return api("/api/bookmarks", {
      method: "POST",
      body: JSON.stringify({ caseSlug: slug, bookmarked: next }),
    })
      .then(function () {
        return true;
      })
      .catch(function () {
        bookmarked[slug] = !next;
        paintSlug(slug);
        return false;
      });
  }

  function initBookmarks(onReady) {
    var buttons = qsa("[data-bookmark-toggle]");

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var slug = btn.getAttribute("data-slug");
        if (!isSignedIn) {
          window.location.href = "/signin?next=" + encodeURIComponent("/cases/" + slug);
          return;
        }
        if (btn.disabled) return;
        btn.disabled = true;
        btn.classList.add("opacity-50");
        writeBookmark(slug).then(function () {
          btn.disabled = false;
          btn.classList.remove("opacity-50");
        });
      });
    });

    if (!isSignedIn) {
      if (onReady) onReady();
      return;
    }

    api("/api/bookmarks")
      .then(function (data) {
        var list = (data && data.bookmarks) || [];
        list.forEach(function (b) {
          if (b && b.slug) bookmarked[b.slug] = true;
        });
      })
      .catch(function () {
        /* bookmarks are a convenience; failure just leaves the set empty */
      })
      .then(function () {
        buttons.forEach(function (btn) {
          paintBookmark(btn, Boolean(bookmarked[btn.getAttribute("data-slug")]));
        });
        if (onReady) onReady();
      });
  }

  /* ------------------------------------------------------------------ */
  /* Case library                                                        */
  /* ------------------------------------------------------------------ */

  var SORTS = ["relevance", "year-desc", "year-asc", "title"];

  function initLibrary() {
    var search = qs("[data-library-search]");
    var results = qs("[data-library-results]");
    if (!search || !results) return null;

    var sortSelect = qs("[data-library-sort]");
    var categoryChips = qsa("[data-library-category]");
    var difficultyChips = qsa("[data-library-difficulty]");
    var savedSwitch = qs("[data-library-saved]");
    var savedKnob = qs("[data-library-saved-knob]");
    var clearButtons = qsa("[data-library-clear]");
    var countEl = qs("[data-library-count]");
    var emptyEl = qs("[data-library-empty]");
    var emptyTitle = qs("[data-library-empty-title]");
    var emptyBody = qs("[data-library-empty-body]");
    var cards = qsa("[data-case-card]", results);

    cards.forEach(function (card, index) {
      card.setAttribute("data-order", String(index));
    });

    var params = new URLSearchParams(window.location.search);
    var state = {
      query: params.get("q") || "",
      categories: parseList(params.get("category")),
      difficulties: parseList(params.get("difficulty")),
      sort: SORTS.indexOf(params.get("sort")) >= 0 ? params.get("sort") : "relevance",
      saved: params.get("saved") === "1",
    };

    /* Initialise the controls from the URL. */
    search.value = state.query;
    if (sortSelect) sortSelect.value = state.sort;
    categoryChips.forEach(function (chip) {
      var on = state.categories.indexOf(chip.getAttribute("data-library-category")) >= 0;
      chip.setAttribute("aria-pressed", on ? "true" : "false");
      swapClass(chip, on);
    });
    difficultyChips.forEach(function (chip) {
      var on = state.difficulties.indexOf(chip.getAttribute("data-library-difficulty")) >= 0;
      chip.setAttribute("aria-pressed", on ? "true" : "false");
      swapClass(chip, on);
    });

    function reflectSaved() {
      if (!savedSwitch) return;
      savedSwitch.setAttribute("aria-checked", state.saved ? "true" : "false");
      swapClass(savedSwitch, state.saved);
      if (savedKnob) savedKnob.style.transform = state.saved ? "translateX(1.4rem)" : "translateX(0.2rem)";
    }
    reflectSaved();

    function sortCards() {
      var ordered = cards.slice();
      if (state.sort === "title") {
        ordered.sort(function (a, b) {
          return (a.getAttribute("data-title") || "").localeCompare(b.getAttribute("data-title") || "");
        });
      } else if (state.sort === "year-desc") {
        ordered.sort(function (a, b) {
          return (+b.getAttribute("data-year")) - (+a.getAttribute("data-year"));
        });
      } else if (state.sort === "year-asc") {
        ordered.sort(function (a, b) {
          return (+a.getAttribute("data-year")) - (+b.getAttribute("data-year"));
        });
      } else {
        ordered.sort(function (a, b) {
          return (+a.getAttribute("data-order")) - (+b.getAttribute("data-order"));
        });
      }
      ordered.forEach(function (card) {
        results.appendChild(card);
      });
    }

    function syncUrl() {
      var sp = new URLSearchParams();
      if (state.query.trim()) sp.set("q", state.query.trim());
      if (state.categories.length) sp.set("category", state.categories.join(","));
      if (state.difficulties.length) sp.set("difficulty", state.difficulties.join(","));
      if (state.sort !== "relevance") sp.set("sort", state.sort);
      if (state.saved) sp.set("saved", "1");
      var qs = sp.toString();
      window.history.replaceState(null, "", qs ? "?" + qs : window.location.pathname);
    }

    function apply() {
      var terms = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
      var cats = state.categories;
      var diffs = state.difficulties;
      var visible = 0;

      cards.forEach(function (card) {
        var ok = true;
        if (cats.length) {
          var cardCats = (card.getAttribute("data-categories") || "").split("|");
          ok = cats.some(function (c) {
            return cardCats.indexOf(c) >= 0;
          });
        }
        if (ok && diffs.length) {
          ok = diffs.indexOf(card.getAttribute("data-difficulty")) >= 0;
        }
        if (ok && state.saved) {
          ok = Boolean(bookmarked[card.getAttribute("data-slug")]);
        }
        if (ok && terms.length) {
          var hay = card.getAttribute("data-search") || "";
          ok = terms.every(function (t) {
            return hay.indexOf(t) >= 0;
          });
        }
        card.classList.toggle("hidden", !ok);
        if (ok) visible += 1;
      });

      sortCards();

      if (countEl) {
        countEl.textContent = pluralise(visible, "case") + (state.saved ? " saved" : "");
      }

      results.classList.toggle("hidden", visible === 0);
      if (emptyEl) emptyEl.classList.toggle("hidden", visible !== 0);
      if (emptyTitle && emptyBody) {
        if (state.saved) {
          emptyTitle.textContent = "No bookmarked cases match";
          emptyBody.textContent =
            "You have not saved any case that matches the current filters. Clear the filters or bookmark a case.";
        } else {
          emptyTitle.textContent = "No cases match your filters";
          emptyBody.textContent =
            "Try a different search term, or clear the filters to see the whole library.";
        }
      }

      var activeFilters =
        (state.query.trim() ? 1 : 0) +
        cats.length +
        diffs.length +
        (state.saved ? 1 : 0) +
        (state.sort !== "relevance" ? 1 : 0);
      clearButtons.forEach(function (btn) {
        btn.classList.toggle("hidden", activeFilters === 0);
      });

      syncUrl();
    }

    function toggleIn(list, value) {
      var index = list.indexOf(value);
      if (index >= 0) list.splice(index, 1);
      else list.push(value);
    }

    var debounce = 0;
    search.addEventListener("input", function () {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(function () {
        state.query = search.value;
        apply();
      }, 220);
    });

    if (sortSelect) {
      sortSelect.addEventListener("change", function () {
        state.sort = SORTS.indexOf(sortSelect.value) >= 0 ? sortSelect.value : "relevance";
        apply();
      });
    }

    categoryChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        toggleIn(state.categories, chip.getAttribute("data-library-category"));
        var on = state.categories.indexOf(chip.getAttribute("data-library-category")) >= 0;
        chip.setAttribute("aria-pressed", on ? "true" : "false");
        swapClass(chip, on);
        apply();
      });
    });

    difficultyChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        toggleIn(state.difficulties, chip.getAttribute("data-library-difficulty"));
        var on = state.difficulties.indexOf(chip.getAttribute("data-library-difficulty")) >= 0;
        chip.setAttribute("aria-pressed", on ? "true" : "false");
        swapClass(chip, on);
        apply();
      });
    });

    if (savedSwitch && !savedSwitch.disabled) {
      savedSwitch.addEventListener("click", function () {
        state.saved = !state.saved;
        reflectSaved();
        apply();
      });
    }

    function clearAll() {
      state.query = "";
      state.categories = [];
      state.difficulties = [];
      state.sort = "relevance";
      state.saved = false;
      search.value = "";
      if (sortSelect) sortSelect.value = "relevance";
      categoryChips.forEach(function (chip) {
        chip.setAttribute("aria-pressed", "false");
        swapClass(chip, false);
      });
      difficultyChips.forEach(function (chip) {
        chip.setAttribute("aria-pressed", "false");
        swapClass(chip, false);
      });
      reflectSaved();
      apply();
    }

    clearButtons.forEach(function (btn) {
      btn.addEventListener("click", clearAll);
    });

    window.addEventListener("popstate", function () {
      var p = new URLSearchParams(window.location.search);
      state.query = p.get("q") || "";
      state.categories = parseList(p.get("category"));
      state.difficulties = parseList(p.get("difficulty"));
      state.sort = SORTS.indexOf(p.get("sort")) >= 0 ? p.get("sort") : "relevance";
      state.saved = p.get("saved") === "1";
      search.value = state.query;
      if (sortSelect) sortSelect.value = state.sort;
      categoryChips.forEach(function (chip) {
        var on = state.categories.indexOf(chip.getAttribute("data-library-category")) >= 0;
        chip.setAttribute("aria-pressed", on ? "true" : "false");
        swapClass(chip, on);
      });
      difficultyChips.forEach(function (chip) {
        var on = state.difficulties.indexOf(chip.getAttribute("data-library-difficulty")) >= 0;
        chip.setAttribute("aria-pressed", on ? "true" : "false");
        swapClass(chip, on);
      });
      reflectSaved();
      apply();
    });

    apply();
    return apply;
  }

  /* ------------------------------------------------------------------ */
  /* Judgment hide switch                                                */
  /* ------------------------------------------------------------------ */

  function initJudgment() {
    var panel = qs("[data-judgment-panel]");
    if (!panel) return;

    var toggle = qs("[data-judgment-toggle]", panel);
    var knob = qs("[data-judgment-knob]", panel);
    var hiddenPanel = qs("[data-judgment-hidden]", panel);
    var content = qs("[data-judgment-content]", panel);
    if (!toggle || !hiddenPanel || !content) return;

    function reflect(hidden) {
      toggle.setAttribute("aria-checked", hidden ? "true" : "false");
      swapClass(toggle, hidden);
      if (knob) knob.style.transform = hidden ? "translateX(1.4rem)" : "translateX(0.2rem)";
      hiddenPanel.classList.toggle("hidden", !hidden);
      content.classList.toggle("hidden", hidden);
    }

    toggle.addEventListener("click", function () {
      reflect(toggle.getAttribute("aria-checked") !== "true");
    });
  }

  /* ------------------------------------------------------------------ */
  /* Home hero preview                                                   */
  /* ------------------------------------------------------------------ */

  function initHeroPreview() {
    var root = qs("[data-hero-preview]");
    if (!root) return;

    var roleButtons = qsa("[data-hero-role]", root);
    var caseButtons = qsa("[data-hero-case]", root);
    var turns = qsa("[data-hero-turn]", root);
    var label = qs("[data-hero-turn-label]", root);
    var caseLine = qs("[data-hero-case-line]", root);
    var micButton = qs("[data-hero-mic]", root);
    var micOn = qs("[data-hero-mic-on]", root);
    var micOff = qs("[data-hero-mic-off]", root);
    var micStatus = qs("[data-hero-mic-status]", root);
    var bars = qsa("[data-hero-waves] > span", root);

    var activeCase = 0;
    var activeRole = roleButtons.length ? roleButtons[0].getAttribute("data-hero-role") : null;

    bars.forEach(function (bar) {
      bar.__anim = bar.style.animation;
      bar.__delay = bar.style.animationDelay;
    });

    function reflectTurn() {
      var key = activeCase + "-" + activeRole;
      turns.forEach(function (t) {
        t.classList.toggle("hidden", t.getAttribute("data-hero-turn") !== key);
      });

      roleButtons.forEach(function (btn) {
        var on = btn.getAttribute("data-hero-role") === activeRole;
        btn.setAttribute("aria-checked", on ? "true" : "false");
        swapClass(btn, on);
        if (on && label) label.textContent = btn.textContent.trim();
      });

      caseButtons.forEach(function (btn) {
        var on = btn.getAttribute("data-hero-case") === String(activeCase);
        btn.setAttribute("aria-current", on ? "true" : "false");
        swapClass(btn, on);
        if (on && caseLine) {
          var title = btn.getAttribute("data-hero-case-title") || "";
          var citation = btn.getAttribute("data-hero-case-citation") || "";
          caseLine.textContent = title + " · " + citation;
        }
      });
    }

    roleButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeRole = btn.getAttribute("data-hero-role");
        reflectTurn();
      });
    });

    caseButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeCase = parseInt(btn.getAttribute("data-hero-case"), 10) || 0;
        reflectTurn();
      });
    });

    if (micButton) {
      function setMic(on) {
        micButton.setAttribute("aria-pressed", on ? "true" : "false");
        micButton.setAttribute(
          "aria-label",
          on ? "Mute the microphone indicator" : "Unmute the microphone indicator",
        );
        swapClass(micButton, on);
        if (micOn) micOn.classList.toggle("hidden", !on);
        if (micOff) micOff.classList.toggle("hidden", on);
        if (micStatus) micStatus.textContent = on ? "Listening" : "Muted";
        bars.forEach(function (bar) {
          bar.style.opacity = on ? "0.6" : "0.2";
          if (on) {
            bar.style.animation = bar.__anim || "";
            bar.style.animationDelay = bar.__delay || "";
          } else {
            bar.style.animation = "none";
          }
        });
      }

      micButton.addEventListener("click", function () {
        setMic(micButton.getAttribute("aria-pressed") !== "true");
      });
    }

    reflectTurn();
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    var applyLibrary = initLibrary();
    initJudgment();
    initHeroPreview();
    initBookmarks(function () {
      if (applyLibrary) applyLibrary();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
