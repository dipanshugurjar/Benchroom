/* Benchroom — live 1v1 (lobby + room).
 *
 * Ports `LiveLobby.tsx`, `LiveRoomView.tsx`, `useLiveRoom.ts` and `peer.ts`.
 * Two surfaces share this file:
 *
 *   - the lobby: lists open rooms, opens a moot or takes a seat, and remembers
 *     the seat in session storage;
 *   - the room: polls for state, the transcript and WebRTC signals; opens the
 *     local camera and microphone; and relays offers, answers and ICE
 *     candidates through the room so two browsers connect directly.
 *
 * Everything degrades gracefully: with no JavaScript the pages still render,
 * and with no camera or microphone the moot still runs over text.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Shared helpers                                                      */
  /* ------------------------------------------------------------------ */

  var SEAT_PREFIX = "benchroom.live.seat.";
  var POLL_MS = 1200;
  var LOBBY_POLL_MS = 4000;
  var SIDE_SHORT = { petitioner: "Petitioner", respondent: "Respondent" };
  var SIDE_LABELS = {
    petitioner: "Petitioner / Appellant",
    respondent: "Respondent",
  };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var SVG = {
    gavel:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="M13.5 4.5 19 10l-2 2-5.5-5.5ZM11 8 4.5 14.5 9 19l6.5-6.5"/><path d="M4 21h9"/></svg>',
    user:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-5 sm:size-6"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
  };

  var BADGE_BASE =
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium leading-none tracking-[0.01em] ";
  var BADGE_TONES = {
    neutral: "text-secondary border-hairline bg-[var(--surface-sunken)]",
    accent:
      "text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))] border-[color-mix(in_oklab,var(--accent)_34%,transparent)] bg-[var(--accent-soft)]",
    positive:
      "text-[color-mix(in_oklab,#3a5748_82%,var(--text-primary))] border-[color-mix(in_oklab,#3a5748_34%,transparent)] bg-[color-mix(in_oklab,#3a5748_12%,transparent)]",
    caution:
      "text-[color-mix(in_oklab,#8a6531_82%,var(--text-primary))] border-[color-mix(in_oklab,#8a6531_34%,transparent)] bg-[color-mix(in_oklab,#8a6531_12%,transparent)]",
  };

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function api(path, init) {
    return window.benchroom.api(path, init);
  }

  function readConfig(id) {
    var node = document.getElementById(id);
    if (!node) return {};
    try {
      return JSON.parse(node.textContent || "{}") || {};
    } catch (e) {
      return {};
    }
  }

  function show(node, on) {
    if (node) node.hidden = !on;
  }

  function setText(node, value) {
    if (node) node.textContent = value == null ? "" : String(value);
  }

  function initials(name) {
    var parts = String(name || "").split(/\s+/).filter(Boolean);
    var out = "";
    for (var i = 0; i < parts.length && i < 2; i += 1) out += parts[i].charAt(0).toUpperCase();
    return out;
  }

  function formatDateTime(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "—";
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() + ", " + hh + ":" + mm;
  }

  function badgeEl(tone, label) {
    var span = document.createElement("span");
    span.className = BADGE_BASE + (BADGE_TONES[tone] || BADGE_TONES.neutral);
    span.textContent = label;
    return span;
  }

  /* Segmented controls keep their class lists on data-active/data-idle so the
     markup matches the server-rendered state and only className swaps here. */
  function selectIn(group, attr, onClick) {
    if (!group) return;
    qsa("button", group).forEach(function (button) {
      button.addEventListener("click", function () {
        onClick(button.getAttribute(attr));
      });
    });
  }

  function applyPressed(buttons, isActive) {
    buttons.forEach(function (button) {
      var on = isActive(button);
      if (button.getAttribute("role") === "radio") button.setAttribute("aria-checked", on ? "true" : "false");
      else button.setAttribute("aria-pressed", on ? "true" : "false");
      var active = button.getAttribute("data-active-class");
      var idle = button.getAttribute("data-idle-class");
      if (active && idle) button.className = on ? active : idle;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Seat storage                                                        */
  /* ------------------------------------------------------------------ */

  function saveSeat(roomId, seat) {
    try {
      window.sessionStorage.setItem(SEAT_PREFIX + roomId, JSON.stringify(seat));
    } catch (e) {
      /* storage unavailable */
    }
  }

  function loadSeat(roomId) {
    try {
      var raw = window.sessionStorage.getItem(SEAT_PREFIX + roomId);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function clearSeat(roomId) {
    try {
      window.sessionStorage.removeItem(SEAT_PREFIX + roomId);
    } catch (e) {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------------ */
  /* LivePeer — one WebRTC connection (port of `peer.ts`)                */
  /* ------------------------------------------------------------------ */

  var ICE_SERVERS = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];

  // How long to wait for a link to come up before re-negotiating it.
  var RECONNECT_MS = 4000;

  /* A direct audio/video link between the two counsel.
   *
   * Exactly one side is the `initiator`, and only that side creates an offer;
   * the other waits and answers. Two simultaneous offerers were what left one
   * counsel unable to see the other, so now only one ever offers. A watchdog
   * re-offers (an ICE restart) whenever the link does not come up, and either
   * side may ask the initiator to restart if the call drops. */
  function LivePeer(opts) {
    this.initiator = Boolean(opts.initiator);
    this.selfId = opts.selfId;
    this.peerId = opts.peerId;
    this.sendSignal = opts.sendSignal;
    this.onRemoteStream = opts.onRemoteStream;
    this.onState = opts.onState;
    this.closed = false;
    this.pending = []; // remote ICE candidates awaiting a remote description
    this.attempts = 0; // re-negotiation attempts
    this.watchdog = null;
    this.fallbackStream = null;
    this.pc = null;

    if (typeof window === "undefined" || typeof window.RTCPeerConnection === "undefined") return;

    var pc = new window.RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    var self = this;
    var stream = opts.localStream;

    if (stream && stream.getTracks().length) {
      stream.getTracks().forEach(function (track) {
        pc.addTrack(track, stream);
      });
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addTransceiver("video", { direction: "recvonly" });
    }

    pc.ontrack = function (event) {
      var remote = event.streams && event.streams[0];
      if (remote) {
        self.onRemoteStream(remote);
      } else if (event.track) {
        /* Some browsers deliver a track without a stream; wrap it so the other
           counsel still appears. */
        if (!self.fallbackStream) self.fallbackStream = new window.MediaStream();
        if (self.fallbackStream.getTracks().indexOf(event.track) < 0) {
          self.fallbackStream.addTrack(event.track);
        }
        self.onRemoteStream(self.fallbackStream);
      }
    };

    pc.onicecandidate = function (event) {
      if (event.candidate && !self.closed) {
        self.sendSignal({ toId: self.peerId, kind: "ice", payload: event.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = function () {
      if (!self.pc) return;
      var connectionState = self.pc.connectionState;
      self.onState(connectionState);
      if (connectionState === "connected") {
        self.attempts = 0;
        self.clearWatchdog();
      } else if (connectionState === "failed") {
        self.recover();
      }
    };

    if (this.initiator) this.offer(false);
  }

  LivePeer.prototype.connectionState = function () {
    return this.pc ? this.pc.connectionState : "closed";
  };

  /* Create and send an offer; `iceRestart` gathers fresh candidates so a
     stalled link can be rebuilt in place, without tearing it down. */
  LivePeer.prototype.offer = async function (iceRestart) {
    var pc = this.pc;
    if (!pc || this.closed) return;
    try {
      var offer = await pc.createOffer({ iceRestart: Boolean(iceRestart) });
      if (this.closed) return;
      await pc.setLocalDescription(offer);
      if (this.closed) return;
      this.sendSignal({ toId: this.peerId, kind: "offer", payload: pc.localDescription.toJSON() });
      this.armWatchdog();
    } catch (e) {
      this.armWatchdog();
    }
  };

  LivePeer.prototype.armWatchdog = function () {
    var self = this;
    this.clearWatchdog();
    this.watchdog = window.setTimeout(function () {
      self.watchdog = null;
      if (self.closed || !self.pc || self.pc.connectionState === "connected") return;
      self.recover();
    }, RECONNECT_MS);
  };

  LivePeer.prototype.clearWatchdog = function () {
    if (this.watchdog) {
      window.clearTimeout(this.watchdog);
      this.watchdog = null;
    }
  };

  /* The link is not up: the initiator restarts ICE, and the responder asks the
     initiator to do so. Either way the connection is rebuilt in place. */
  LivePeer.prototype.recover = function () {
    if (this.closed || !this.pc || this.pc.connectionState === "connected") return;
    if (this.attempts >= 8) return;
    this.attempts += 1;
    if (this.initiator) {
      this.offer(true);
    } else {
      this.sendSignal({ toId: this.peerId, kind: "renegotiate", payload: null });
      this.armWatchdog();
    }
  };

  LivePeer.prototype.handleSignal = async function (signal) {
    var pc = this.pc;
    if (!pc || this.closed) return;

    if (signal.kind === "bye") {
      this.close();
      return;
    }
    if (signal.kind === "renegotiate") {
      if (this.initiator) this.recover();
      return;
    }

    try {
      if (signal.kind === "offer") {
        /* Only the responder answers, and never while it is mid-answer. */
        if (this.initiator || pc.signalingState === "have-local-offer") return;
        await pc.setRemoteDescription(signal.payload);
        await this.flushPending();
        var answer = await pc.createAnswer();
        if (this.closed) return;
        await pc.setLocalDescription(answer);
        if (this.closed) return;
        this.sendSignal({ toId: this.peerId, kind: "answer", payload: pc.localDescription.toJSON() });
        this.armWatchdog();
      } else if (signal.kind === "answer") {
        /* Only the initiator accepts an answer, and only for its live offer. */
        if (!this.initiator || pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(signal.payload);
        await this.flushPending();
      } else if (signal.kind === "ice") {
        var candidate = signal.payload;
        if (!candidate) return;
        if (!pc.remoteDescription) {
          this.pending.push(candidate);
          return;
        }
        await pc.addIceCandidate(candidate);
      }
    } catch (e) {
      /* tolerate a malformed or out-of-order signal */
    }
  };

  LivePeer.prototype.flushPending = async function () {
    var pc = this.pc;
    if (!pc || !pc.remoteDescription) return;
    var queued = this.pending;
    this.pending = [];
    for (var i = 0; i < queued.length; i += 1) {
      try {
        await pc.addIceCandidate(queued[i]);
      } catch (e) {
        /* ignore a stale candidate */
      }
    }
  };

  LivePeer.prototype.close = function () {
    if (this.closed) return;
    this.closed = true;
    this.pending = [];
    try {
      if (this.pc) this.pc.close();
    } catch (e) {
      /* already closed */
    }
    this.pc = null;
  };

  LivePeer.prototype.sayBye = function () {
    if (!this.closed) this.sendSignal({ toId: this.peerId, kind: "bye", payload: null });
    this.close();
  };

  /* ------------------------------------------------------------------ */
  /* Lobby                                                               */
  /* ------------------------------------------------------------------ */

  function initLobby() {
    var root = qs("[data-lobby]");
    if (!root) return;

    var config = readConfig("lobby-config");
    var pollMs = config.pollMs || LOBBY_POLL_MS;

    var nameInput = qs("#live-name");
    var sideGroup = qs("[data-lobby-side]");
    var tabGroup = qs("[data-lobby-tab]");
    var visGroup = qs("[data-lobby-visibility]");
    var visHint = qs("[data-lobby-visibility-hint]");
    var motionButtons = qsa("[data-motion-index]");
    var caseSearch = qs("[data-lobby-case-search]");
    var caseList = qs("[data-lobby-case-list]");
    var customInput = qs("#live-custom");
    var errorBox = qs("[data-lobby-error]");
    var errorText = qs("[data-lobby-error-text]");
    var createButton = qs("[data-lobby-create]");
    var createLabel = qs("[data-lobby-create-label]");
    var roomsLoading = qs("[data-lobby-rooms-loading]");
    var roomsEmpty = qs("[data-lobby-rooms-empty]");
    var roomsList = qs("[data-lobby-rooms]");
    var codeInput = qs("#live-code");
    var codeButton = qs("[data-lobby-code-join]");

    var state = {
      side: "petitioner",
      tab: "motions",
      motionIndex: 0,
      cases: null,
      caseQuery: "",
      caseSlug: null,
      visibility: "public",
      joiningId: null,
      creating: false,
    };

    function name() {
      return ((nameInput && nameInput.value) || "").trim();
    }

    function setError(message) {
      setText(errorText, message || "");
      show(errorBox, Boolean(message));
    }

    function renderSides() {
      applyPressed(qsa("button", sideGroup), function (button) {
        return button.getAttribute("data-side-value") === state.side;
      });
    }

    function renderTabs() {
      applyPressed(qsa("button", tabGroup), function (button) {
        return button.getAttribute("data-tab-value") === state.tab;
      });
      show(qs('[data-lobby-panel="motions"]'), state.tab === "motions");
      show(qs('[data-lobby-panel="cases"]'), state.tab === "cases");
      show(qs('[data-lobby-panel="custom"]'), state.tab === "custom");
      if (state.tab === "cases" && state.cases === null) loadCases();
    }

    function renderMotions() {
      applyPressed(motionButtons, function (button) {
        return Number(button.getAttribute("data-motion-index")) === state.motionIndex;
      });
    }

    function renderVisibility() {
      applyPressed(qsa("button", visGroup), function (button) {
        return button.getAttribute("data-visibility-value") === state.visibility;
      });
      setText(
        visHint,
        state.visibility === "public"
          ? "Anyone in the lobby can take the other seat."
          : "Share the room code to invite one opponent.",
      );
    }

    /* Side control */
    selectIn(sideGroup, "data-side-value", function (value) {
      state.side = value;
      renderSides();
    });

    /* Tabs */
    selectIn(tabGroup, "data-tab-value", function (value) {
      state.tab = value;
      renderTabs();
    });

    /* Motions */
    motionButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        state.motionIndex = Number(button.getAttribute("data-motion-index")) || 0;
        renderMotions();
      });
    });

    /* Visibility */
    selectIn(visGroup, "data-visibility-value", function (value) {
      state.visibility = value;
      renderVisibility();
    });

    /* Case library */
    function loadCases() {
      api("/api/cases")
        .then(function (data) {
          state.cases = (data && data.results) || [];
          renderCases();
        })
        .catch(function () {
          state.cases = [];
          renderCases();
        });
    }

    function renderCases() {
      if (!caseList) return;
      var all = state.cases || [];
      var query = state.caseQuery.trim().toLowerCase();
      var filtered = all.filter(function (c) {
        if (!query) return true;
        return (c.shortTitle + " " + c.citation + " " + c.year).toLowerCase().indexOf(query) >= 0;
      });

      caseList.innerHTML = "";
      if (state.cases === null) {
        caseList.appendChild(hint("Loading cases…"));
        return;
      }
      if (!filtered.length) {
        caseList.appendChild(hint("No cases match."));
        return;
      }
      filtered.forEach(function (c) {
        caseList.appendChild(caseRow(c));
      });
    }

    function hint(text) {
      var p = document.createElement("p");
      p.className = "px-4 py-3 text-[0.82rem] text-tertiary";
      p.textContent = text;
      return p;
    }

    function caseRow(c) {
      var selected = c.slug === state.caseSlug;
      var button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.className =
        "flex w-full flex-col gap-0.5 border-b border-hairline px-4 py-2.5 text-left transition-colors last:border-b-0 " +
        (selected ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-sunken)]");
      var title = document.createElement("span");
      title.className = "text-[0.83rem] font-medium text-primary";
      title.textContent = c.shortTitle;
      var meta = document.createElement("span");
      meta.className = "text-[0.72rem] text-tertiary";
      meta.textContent = c.citation + " · " + c.year;
      button.appendChild(title);
      button.appendChild(meta);
      button.addEventListener("click", function () {
        state.caseSlug = c.slug;
        renderCases();
      });
      return button;
    }

    if (caseSearch) {
      caseSearch.addEventListener("input", function () {
        state.caseQuery = caseSearch.value || "";
        renderCases();
      });
    }

    /* Build the topic exactly as `buildTopic` did. */
    function buildTopic() {
      if (state.tab === "motions") {
        var button = motionButtons[state.motionIndex] || motionButtons[0];
        var title = button ? qs("span", button).textContent : "";
        return { kind: "custom", custom: title, title: title };
      }
      if (state.tab === "custom") {
        var value = ((customInput && customInput.value) || "").trim();
        return { kind: "custom", custom: value, title: value };
      }
      var found = (state.cases || []).filter(function (c) {
        return c.slug === state.caseSlug;
      })[0];
      return {
        kind: "case",
        caseSlug: state.caseSlug || undefined,
        title: found ? found.shortTitle : "Case moot",
      };
    }

    function setCreating(busy) {
      state.creating = busy;
      if (createButton) createButton.disabled = busy;
      if (createLabel) {
        setText(createLabel, busy ? "Opening…" : "Open the courtroom");
      }
    }

    async function createRoom() {
      setError(null);
      if (!name()) return setError("Tell us your name first.");
      if (state.tab === "custom" && ((customInput && customInput.value) || "").trim().length < 3) {
        return setError("Write the statement you want to debate.");
      }
      if (state.tab === "cases" && !state.caseSlug) return setError("Choose a case from the library.");

      setCreating(true);
      try {
        var data = await api("/api/live/rooms", {
          method: "POST",
          body: JSON.stringify({
            name: name(),
            side: state.side,
            topic: buildTopic(),
            visibility: state.visibility,
          }),
        });
        if (!data || !data.room || !data.seat) {
          setError((data && data.error) || "The moot could not be created.");
          setCreating(false);
          return;
        }
        saveSeat(data.room.id, data.seat);
        window.location.href = "/live/" + data.room.id;
      } catch (err) {
        setError((err && err.message) || "The moot could not be created. Please try again.");
        setCreating(false);
      }
    }

    async function joinRoom(roomId, takenSide) {
      setError(null);
      if (!name()) return setError("Tell us your name before you take a seat.");
      state.joiningId = roomId;
      renderRooms();
      try {
        var data = await api("/api/live/rooms/" + roomId + "/join", {
          method: "POST",
          body: JSON.stringify({ name: name(), side: takenSide }),
        });
        if (!data || !data.room || !data.seat) {
          setError((data && data.error) || "That seat could not be taken.");
          state.joiningId = null;
          renderRooms();
          return;
        }
        saveSeat(data.room.id, data.seat);
        window.location.href = "/live/" + data.room.id;
      } catch (err) {
        setError((err && err.message) || "That seat could not be taken. Please try again.");
        state.joiningId = null;
        renderRooms();
      }
    }

    async function joinByCode() {
      var trimmed = ((codeInput && codeInput.value) || "").trim().toUpperCase();
      if (!trimmed) return;
      setError(null);
      try {
        var data = await api("/api/live/rooms/" + trimmed);
        if (!data || !data.room) {
          setError("No moot exists with that code.");
          return;
        }
        var open = (data.room.openSeats || [])[0];
        if (!open) {
          setError("Both seats in that moot are taken.");
          return;
        }
        await joinRoom(data.room.id, open);
      } catch (err) {
        if (err && err.status === 404) setError("No moot exists with that code.");
        else setError("That code could not be looked up.");
      }
    }

    var roomsCache = null;

    function renderRooms() {
      if (!roomsList) return;
      var rooms = roomsCache;
      show(roomsLoading, rooms === null);
      show(roomsEmpty, rooms !== null && rooms.length === 0);
      show(roomsList, rooms !== null && rooms.length > 0);
      if (!rooms || !rooms.length) return;

      roomsList.innerHTML = "";
      rooms.forEach(function (room) {
        roomsList.appendChild(roomRow(room));
      });
      // Keep segmented state in sync when Side changes render order.
      renderSides();
    }

    function roomRow(room) {
      var host = (room.participants || [])[0];
      var openSeat = (room.openSeats || [])[0];

      var li = document.createElement("li");
      li.className =
        "group flex items-center gap-3 rounded-2xl border border-hairline bg-[var(--surface-glass-subtle)] p-3 transition-[border-color,background-color,box-shadow,transform] duration-300 ease-[var(--ease-out-soft)] hover:-translate-y-0.5 hover:border-hairline-strong hover:bg-[var(--surface-glass)] hover:shadow-[var(--shadow-ambient)]";

      var avatar = document.createElement("span");
      avatar.className =
        "grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(152deg,color-mix(in_oklab,var(--accent)_26%,transparent),transparent_72%)] text-[0.78rem] font-semibold text-secondary ring-1 ring-[var(--hairline)]";
      var initial = initials(host && host.name);
      if (initial) avatar.textContent = initial;
      else avatar.innerHTML = SVG.user;

      var info = document.createElement("div");
      info.className = "min-w-0 flex-1";

      var topic = document.createElement("p");
      topic.className = "truncate text-[0.86rem] font-medium text-primary";
      topic.textContent = room.topic ? room.topic.title : "Live moot";
      info.appendChild(topic);

      var meta = document.createElement("div");
      meta.className = "mt-1 flex flex-wrap items-center gap-1.5";
      meta.appendChild(badgeEl("neutral", host && host.name ? host.name : "Counsel"));
      if (openSeat) meta.appendChild(badgeEl("accent", "Needs " + (SIDE_SHORT[openSeat] || openSeat)));
      var when = document.createElement("span");
      when.className = "text-[0.7rem] text-tertiary";
      when.textContent = formatDateTime(room.createdAt);
      meta.appendChild(when);
      info.appendChild(meta);

      var busy = state.joiningId === room.id;
      var ready = Boolean(openSeat) && !busy && Boolean(name());

      var joinButton = document.createElement("button");
      joinButton.type = "button";
      joinButton.className = joinButtonClass();
      joinButton.disabled = !ready;
      joinButton.title = !openSeat
        ? "Both seats are taken"
        : !name()
          ? "Add your name to take a seat"
          : "Take the open seat";
      joinButton.textContent = busy ? "Joining…" : "Join";
      joinButton.addEventListener("click", function () {
        if (openSeat) joinRoom(room.id, openSeat);
      });

      li.appendChild(avatar);
      li.appendChild(info);
      li.appendChild(joinButton);
      return li;
    }

    /* Small secondary-button replica so the row matches the server button. */
    function joinButtonClass() {
      return "inline-flex select-none items-center justify-center font-medium tracking-[-0.01em] transition-[background-color,color,opacity,box-shadow,transform,border-color] duration-200 ease-[var(--ease-out-soft)] disabled:cursor-not-allowed disabled:opacity-45 active:translate-y-[0.5px] glass text-primary hover:bg-[var(--surface-glass-strong)] h-8 px-3 text-[0.8rem] gap-1.5 rounded-full";
    }

    function renderCreateAvailability() {
      if (createButton) createButton.disabled = state.creating;
    }

    refreshRooms();
    var timer = window.setInterval(refreshRooms, pollMs);

    async function refreshRooms() {
      try {
        var data = await api("/api/live/rooms");
        roomsCache = (data && data.rooms) || [];
      } catch (e) {
        roomsCache = [];
      }
      renderRooms();
    }

    if (createButton) createButton.addEventListener("click", createRoom);
    if (codeButton) codeButton.addEventListener("click", joinByCode);

    if (nameInput) {
      nameInput.addEventListener("input", function () {
        // Join buttons depend on a name.
        renderRooms();
      });
    }

    renderSides();
    renderTabs();
    renderMotions();
    renderVisibility();
    renderCreateAvailability();

    window.addEventListener("beforeunload", function () {
      window.clearInterval(timer);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Room                                                                */
  /* ------------------------------------------------------------------ */

  function initRoom() {
    var root = qs("[data-room]");
    if (!root) return;

    var config = readConfig("room-config");
    var roomId = config.roomId || root.getAttribute("data-room-id");

    var loadingPanel = qs("[data-room-loading]");
    var noseatPanel = qs("[data-room-noseat]");
    var seatedPanel = qs("[data-room-seated]");
    var peekError = qs("[data-room-peek-error]");
    var seatPicker = qs("[data-seat-picker]");
    var openingText = qs("[data-room-opening]");

    var briefModal = qs("[data-brief-modal]");
    var briefBackdrop = qs("[data-brief-backdrop]");
    var briefOpenBtn = qs("[data-brief-open]");
    var briefCloseBtns = qsa("[data-brief-close]");

    var state = {
      seat: undefined, // undefined = loading, null = no seat, object = seated
      room: null,
      messages: [],
      loaded: false,
      error: null,
      mediaError: null,
      localStream: null,
      remoteStream: null,
      mediaReady: false,
      micOn: true,
      cameraOn: true,
      peerState: "idle",
      sending: false,
      judgeThinking: false,
      ending: false,
      channel: "submission",
      draft: "",
      copied: false,
      voice: false,
      notice: null,
      briefOpen: false,
      liveStartedAt: null,
      seatPickerFocused: false,
    };

    var lastSeq = 0;
    var peerObj = null;
    var peerIdRef = null;
    var pollTimer = null;
    var timerHandle = null;
    var spokenRef = 0;
    var draftEl = qs("[data-room-draft]");

    /* ---------------- seat picker ---------------- */

    state.seat = loadSeat(roomId);

    async function loadPeek() {
      try {
        var data = await api("/api/live/rooms/" + roomId);
        if (!data || !data.room) throw new Error("missing");
        state.peekRoom = data.room;
        renderNoSeat();
      } catch (e) {
        state.peekError = "That moot room does not exist.";
        renderNoSeat();
      }
    }

    function renderNoSeat() {
      show(loadingPanel, false);
      show(seatedPanel, false);
      show(noseatPanel, true);
      show(peekError, Boolean(state.peekError));
      show(openingText, !state.peekError && !state.peekRoom);
      show(seatPicker, !state.peekError && Boolean(state.peekRoom));
      if (state.peekError || !state.peekRoom) return;

      var room = state.peekRoom;
      setText(qs("[data-seat-topic]"), room.topic ? room.topic.title : "Live moot");

      var open = room.openSeats || [];
      var candidates = open.length ? open : [];
      setText(
        qs("[data-seat-free]"),
        open.length
          ? "The " + open.map(function (s) { return SIDE_SHORT[s] || s; }).join(" and ") + " seat is free."
          : "Both seats are taken.",
      );
      show(qs("[data-seat-full]"), open.length === 0);
      show(qs("[data-seat-open]"), open.length > 0);

      if (!open.length) return;

      var sideGroup = qs("[data-seat-side]");
      var selected = candidates[0] || "petitioner";
      var activeClass = "bg-[var(--surface-solid)] text-primary shadow-[var(--shadow-ambient)]";
      var idleClass = "text-tertiary hover:text-secondary";
      sideGroup.innerHTML = "";
      candidates.forEach(function (side) {
        var button = document.createElement("button");
        button.type = "button";
        button.setAttribute("role", "radio");
        button.setAttribute("aria-checked", side === selected ? "true" : "false");
        button.className =
          "rounded-full px-3 py-1.5 text-[0.78rem] font-medium transition-colors duration-200 " +
          (side === selected ? activeClass : idleClass);
        button.textContent = SIDE_SHORT[side] || side;
        button.addEventListener("click", function () {
          selected = side;
          qsa("button", sideGroup).forEach(function (b) {
            b.setAttribute("aria-checked", b === button ? "true" : "false");
            b.className =
              "rounded-full px-3 py-1.5 text-[0.78rem] font-medium transition-colors duration-200 " +
              (b === button ? activeClass : idleClass);
          });
          setText(qs("[data-seat-take-label]"), "Take the " + (SIDE_SHORT[side] || side) + " seat");
        });
        sideGroup.appendChild(button);
      });
      setText(qs("[data-seat-take-label]"), "Take the " + (SIDE_SHORT[selected] || selected) + " seat");

      var takeButton = qs("[data-seat-take]");
      var nameField = qs("#seat-name");
      var seatError = qs("[data-seat-error]");
      var seatErrorText = qs("[data-seat-error-text]");

      takeButton.onclick = async function () {
        var value = ((nameField && nameField.value) || "").trim();
        if (!value) {
          setText(seatErrorText, "Tell us your name first.");
          show(seatError, true);
          return;
        }
        show(seatError, false);
        takeButton.disabled = true;
        setText(qs("[data-seat-take-label]"), "Taking the seat…");
        try {
          var data = await api("/api/live/rooms/" + roomId + "/join", {
            method: "POST",
            body: JSON.stringify({ name: value, side: selected }),
          });
          if (!data || !data.seat) throw new Error((data && data.error) || "That seat could not be taken.");
          saveSeat(roomId, data.seat);
          state.seat = data.seat;
          start();
        } catch (err) {
          setText(seatErrorText, (err && err.message) || "That seat could not be taken. Please try again.");
          show(seatError, true);
          takeButton.disabled = false;
          setText(qs("[data-seat-take-label]"), "Take the " + (SIDE_SHORT[selected] || selected) + " seat");
        }
      };

      /* Meet the counsel at the field, and let Enter take the seat. */
      if (nameField && !state.seatPickerFocused) {
        state.seatPickerFocused = true;
        window.setTimeout(function () {
          try {
            nameField.focus();
          } catch (e) {
            /* focus unavailable */
          }
        }, 80);
      }
      if (nameField) {
        nameField.onkeydown = function (event) {
          if (event.key === "Enter") {
            event.preventDefault();
            takeButton.click();
          }
        };
      }
    }

    /* ---------------- signalling ---------------- */

    function sendSignal(input) {
      if (!state.seat) return;
      api("/api/live/rooms/" + roomId + "/signal", {
        method: "POST",
        body: JSON.stringify({
          participantId: state.seat.participantId,
          secret: state.seat.secret,
          toId: input.toId,
          kind: input.kind,
          payload: input.payload == null ? null : input.payload,
        }),
      }).catch(function () {});
    }

    /* Mirrors `post` from `useLiveRoom.ts`: the seat creds and the body are
       merged into one payload, and the busy flags are held across the request. */
    async function post(path, body, flags) {
      if (!state.seat) return;
      if (flags && flags.sending) state.sending = true;
      if (flags && flags.judge) state.judgeThinking = true;
      renderControls();
      try {
        var payload = { participantId: state.seat.participantId, secret: state.seat.secret };
        Object.keys(body || {}).forEach(function (k) { payload[k] = body[k]; });
        await api("/api/live/rooms/" + roomId + "/" + path, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } catch (e) {
        /* surfaced through the next poll */
      } finally {
        if (flags && flags.sending) state.sending = false;
        if (flags && flags.judge) state.judgeThinking = false;
        renderControls();
      }
    }

    function patchSelf(patch) {
      if (!state.seat) return;
      var payload = { participantId: state.seat.participantId, secret: state.seat.secret };
      Object.keys(patch).forEach(function (k) { payload[k] = patch[k]; });
      api("/api/live/rooms/" + roomId, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }).catch(function () {});
    }

    /* ---------------- polling ---------------- */

    async function tick() {
      if (!state.seat) return;
      try {
        var params = new URLSearchParams({
          participantId: state.seat.participantId,
          secret: state.seat.secret,
          afterSeq: String(lastSeq),
        });
        var data = await api("/api/live/rooms/" + roomId + "/poll?" + params.toString());
        state.room = data.room;
        state.messages = data.messages || [];
        state.error = null;
        state.loaded = true;
        if (state.room && state.room.status === "live" && state.liveStartedAt === null) {
          state.liveStartedAt = Date.now();
        }
        (data.signals || []).forEach(function (incoming) {
          lastSeq = Math.max(lastSeq, incoming.seq);
          if (peerObj) peerObj.handleSignal(incoming);
        });
        render();
        renderTimer();
        maybeBuildPeer();
        maybeSpeak();
        pollTimer = window.setTimeout(tick, POLL_MS);
      } catch (err) {
        if (err && err.status === 404) {
          /* The room is gone — stop polling and say so plainly. */
          state.error = "That moot room no longer exists.";
          render();
          return;
        }
        if (err && err.status === 403) {
          /* Our seat was released elsewhere; fall back to the seat picker. */
          recoverSeat();
          return;
        }
        /* Transient — try again. */
        pollTimer = window.setTimeout(tick, POLL_MS);
      }
    }

    /* A seat can be lost — the room may have been reopened, or the seat
       released from another tab. Drop back to the picker rather than looping
       on a 403. */
    function recoverSeat() {
      if (peerObj) {
        peerObj.close();
        peerObj = null;
        peerIdRef = null;
      }
      state.remoteStream = null;
      state.peerState = "idle";
      state.room = null;
      state.messages = [];
      state.loaded = false;
      state.error = null;
      state.seat = null;
      lastSeq = 0;
      clearSeat(roomId);
      render();
      loadPeek();
    }

    /* ---------------- media ---------------- */

    async function requestMedia() {
      var md = navigator.mediaDevices;
      if (!md || !md.getUserMedia) {
        state.mediaError = "This browser cannot reach a camera or microphone. You can still type.";
        state.mediaReady = true;
        render();
        maybeBuildPeer();
        return;
      }
      try {
        state.localStream = await md.getUserMedia({ video: true, audio: true });
      } catch (e) {
        try {
          state.localStream = await md.getUserMedia({ audio: true });
          state.cameraOn = false;
          state.mediaError = "The camera was unavailable, so only your microphone is on.";
        } catch (e2) {
          state.cameraOn = false;
          state.micOn = false;
          state.mediaError =
            "Camera and microphone were blocked. You can still read and type your submissions.";
        }
      }
      state.mediaReady = true;
      applyTrackEnabled();
      render();
      maybeBuildPeer();
    }

    function applyTrackEnabled() {
      if (!state.localStream) return;
      state.localStream.getAudioTracks().forEach(function (t) { t.enabled = state.micOn; });
      state.localStream.getVideoTracks().forEach(function (t) { t.enabled = state.cameraOn; });
    }

    /* ---------------- peer ---------------- */

    function participants() {
      return (state.room && state.room.participants) || [];
    }

    function meParticipant() {
      if (!state.seat) return null;
      return participants().filter(function (p) { return p.id === state.seat.participantId; })[0] || null;
    }

    function peerParticipant() {
      if (!state.seat) return null;
      return participants().filter(function (p) { return p.id !== state.seat.participantId; })[0] || null;
    }

    function bothPresent() {
      return participants().length === 2;
    }

    function maybeBuildPeer() {
      var peer = peerParticipant();
      if (!state.seat || !peer || !bothPresent() || !state.mediaReady) return;
      if (peerObj && peerIdRef === peer.id) return;
      if (peerObj) {
        peerObj.sayBye();
        peerObj = null;
      }
      state.remoteStream = null;

      peerObj = new LivePeer({
        selfId: state.seat.participantId,
        peerId: peer.id,
        /* One fixed initiator so the two counsel never offer at once. */
        initiator: state.seat.participantId < peer.id,
        localStream: state.localStream,
        sendSignal: sendSignal,
        onRemoteStream: function (stream) {
          state.remoteStream = stream;
          renderTiles();
        },
        onState: function (peerState) {
          state.peerState = peerState;
          renderPeerStatus();
          renderNotices();
        },
      });
      peerIdRef = peer.id;
      state.peerState = peerObj.connectionState();
      renderPeerStatus();
    }

    /* ---------------- actions ---------------- */

    function toggleMic() {
      state.micOn = !state.micOn;
      applyTrackEnabled();
      patchSelf({ micOn: state.micOn });
      renderControls();
      renderTiles();
    }

    function toggleCamera() {
      state.cameraOn = !state.cameraOn;
      applyTrackEnabled();
      patchSelf({ cameraOn: state.cameraOn });
      renderControls();
      renderTiles();
    }

    function send() {
      var text = state.draft.trim();
      if (!text) return;
      state.draft = "";
      if (draftEl) draftEl.value = "";
      var kind = state.channel === "note" ? "chat" : "submission";
      post("message", { text: text, kind: kind }, { sending: true });
      renderControls();
    }

    function askBench() {
      post("judge", {}, { judge: true });
    }

    async function deliverRuling() {
      state.ending = true;
      renderControls();
      try {
        await post("ruling", {});
      } finally {
        state.ending = false;
        renderControls();
      }
    }

    function leave() {
      if (peerObj) {
        peerObj.sayBye();
        peerObj = null;
        peerIdRef = null;
      }
      if (state.seat) {
        var payload = { participantId: state.seat.participantId, secret: state.seat.secret };
        api("/api/live/rooms/" + roomId, {
          method: "DELETE",
          body: JSON.stringify(payload),
        }).catch(function () {});
      }
      clearSeat(roomId);
      window.location.href = "/live";
    }

    function copyInvite() {
      var url = window.location.origin + "/live/" + roomId;
      var done = function () {
        state.copied = true;
        renderHeader();
        window.setTimeout(function () {
          state.copied = false;
          renderHeader();
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () {
          state.notice = "Copy the code below and share it with your opponent.";
          render();
        });
      } else {
        state.notice = "Copy the code below and share it with your opponent.";
        render();
      }
    }

    function toggleVoice() {
      state.voice = !state.voice;
      if (!state.voice && window.speechSynthesis) window.speechSynthesis.cancel();
      renderHeader();
      maybeSpeak();
    }

    function speak(text) {
      try {
        var utter = new window.SpeechSynthesisUtterance(text);
        window.speechSynthesis.speak(utter);
      } catch (e) {
        /* speech synthesis unavailable */
      }
    }

    function maybeSpeak() {
      var judges = state.messages.filter(function (m) { return m.kind === "judge"; });
      if (!state.voice) {
        spokenRef = judges.length;
        return;
      }
      for (var i = spokenRef; i < judges.length; i += 1) speak(judges[i].text);
      spokenRef = judges.length;
    }

    /* ---------------- rendering ---------------- */

    function render() {
      if (state.seat === undefined) {
        show(loadingPanel, true);
        show(noseatPanel, false);
        show(seatedPanel, false);
        return;
      }
      if (state.seat === null) {
        renderNoSeat();
        return;
      }
      show(loadingPanel, false);
      show(noseatPanel, false);
      show(seatedPanel, true);
      renderHeader();
      renderNotices();
      renderTiles();
      renderControls();
      renderInvite();
      renderRuling();
      renderMessages();
      renderFooterNote();
      renderBrief();
    }

    function renderHeader() {
      var room = state.room;
      var ended = room && room.status === "ended";
      var live = bothPresent();

      var statusBadge = qs("[data-room-status]");
      if (statusBadge) {
        statusBadge.className =
          BADGE_BASE +
          (ended ? BADGE_TONES.neutral : live ? BADGE_TONES.positive : BADGE_TONES.caution);
        statusBadge.textContent = ended ? "Concluded" : live ? "Live" : "Waiting for counsel";
      }

      var engineBadge = qs("[data-room-engine]");
      if (engineBadge) {
        var engineLive = room && room.engine === "live";
        engineBadge.className = BADGE_BASE + (engineLive ? BADGE_TONES.accent : BADGE_TONES.neutral);
        engineBadge.textContent = engineLive ? "AI bench · live" : "AI bench · demo";
        show(engineBadge, Boolean(room));
      }

      setText(qs("[data-room-topic]"), room && room.topic ? room.topic.title : "Live moot");

      var voiceButton = qs("[data-room-voice]");
      if (voiceButton) {
        voiceButton.className = state.voice
          ? voiceButton.getAttribute("data-active-class")
          : voiceButton.getAttribute("data-idle-class");
        voiceButton.setAttribute("aria-label", state.voice ? "Mute the bench" : "Voice the bench aloud");
        voiceButton.setAttribute("title", state.voice ? "Bench voice on" : "Bench voice off");
      }
      show(qs("[data-room-voice-on]"), state.voice);
      show(qs("[data-room-voice-off]"), !state.voice);

      show(qs("[data-room-copy-check]"), state.copied);
      setText(qs("[data-room-copy-label]"), state.copied ? "Copied" : "Copy invite");
    }

    /* A live session clock, counted from the moment the moot opens. */
    function renderTimer() {
      var wrap = qs("[data-room-timer]");
      if (!wrap) return;
      var running = Boolean(state.liveStartedAt) && state.room && state.room.status !== "ended";
      show(wrap, running);
      if (!running) return;
      var secs = Math.max(0, Math.floor((Date.now() - state.liveStartedAt) / 1000));
      var mins = Math.floor(secs / 60);
      setText(qs("[data-room-timer-text]"), String(mins).padStart(2, "0") + ":" + String(secs % 60).padStart(2, "0"));
    }

    function renderNotices() {
      setText(qs("[data-room-error-text]"), state.error);
      show(qs("[data-room-error]"), Boolean(state.error));
      setText(qs("[data-room-media-error-text]"), state.mediaError);
      show(qs("[data-room-media-error]"), Boolean(state.mediaError));
      show(qs("[data-room-peer-failed]"), state.peerState === "failed");
      setText(qs("[data-room-notice-text]"), state.notice);
      show(qs("[data-room-notice]"), Boolean(state.notice));
    }

    function updateTile(prefix, opts) {
      var video = qs('[data-' + prefix + '-video]');
      var placeholder = qs('[data-' + prefix + '-placeholder]');
      var avatar = qs('[data-' + prefix + '-avatar]');
      var ptext = qs('[data-' + prefix + '-placeholder-text]');
      var nameEl = qs('[data-' + prefix + '-name]');
      var sideEl = qs('[data-' + prefix + '-side]');
      var micOnEl = qs('[data-' + prefix + '-mic-on]');
      var micOffEl = qs('[data-' + prefix + '-mic-off]');
      var micWrap = qs('[data-' + prefix + '-mic]');
      var camEl = qs('[data-' + prefix + '-camera]');
      var dot = qs('[data-' + prefix + '-dot]');

      var showVideo = Boolean(opts.stream && opts.cameraOn && opts.stream.getVideoTracks().length > 0);

      if (video) {
        if (video.srcObject !== opts.stream) video.srcObject = opts.stream || null;
        show(video, showVideo);
        if (showVideo && video.paused) {
          try {
            var played = video.play();
            if (played && played.catch) played.catch(function () {});
          } catch (e) {
            /* autoplay may wait for a gesture */
          }
        }
      }
      show(placeholder, !showVideo);

      if (avatar) {
        var initial = initials(opts.name);
        if (opts.waiting || !initial) avatar.innerHTML = SVG.user;
        else avatar.textContent = initial;
      }
      if (ptext) setText(ptext, opts.waiting ? "Waiting for the other counsel…" : "Camera off");

      setText(sideEl, opts.side ? SIDE_SHORT[opts.side] || opts.side : "Counsel");
      setText(nameEl, opts.name);
      show(micOnEl, opts.micOn);
      show(micOffEl, !opts.micOn);
      if (micWrap) micWrap.setAttribute("aria-label", opts.micOn ? "Microphone on" : "Microphone off");
      show(camEl, showVideo);

      if (dot) {
        dot.className =
          "absolute right-2.5 top-2.5 size-2.5 rounded-full " +
          (opts.online ? "bg-[#4a8f6a]" : "bg-[#8a8f98]");
        dot.setAttribute("aria-label", opts.online ? "Opponent online" : "Opponent offline");
        dot.setAttribute("title", opts.online ? "Online" : "Offline");
      }
    }

    function renderTiles() {
      var me = meParticipant();
      var peer = peerParticipant();
      updateTile("peer", {
        stream: state.remoteStream,
        name: peer && peer.name ? peer.name : "Opponent",
        side: peer ? peer.side : undefined,
        micOn: peer ? Boolean(peer.micOn) : false,
        cameraOn: peer ? Boolean(peer.cameraOn) : false,
        isSelf: false,
        online: peer ? Boolean(peer.online) : false,
        waiting: !peer,
      });
      updateTile("self", {
        stream: state.localStream,
        name: me && me.name ? me.name : "You",
        side: me ? me.side : undefined,
        micOn: state.micOn,
        cameraOn: state.cameraOn,
        isSelf: true,
        online: true,
        waiting: false,
      });
    }

    function renderPeerStatus() {
      var label =
        state.peerState === "connected"
          ? "Connected"
          : state.peerState === "connecting"
            ? "Connecting…"
            : bothPresent()
              ? "Negotiating…"
              : "Waiting";
      setText(qs("[data-room-peer-label]"), label);
      var dot = qs("[data-room-peer-dot]");
      if (dot) {
        dot.className =
          "size-2 rounded-full " + (state.peerState === "connected" ? "bg-[#4a8f6a]" : "bg-[#c9962f]");
      }
    }

    function applyToggle(button, iconEls, labelEl, on, onLabel, offLabel) {
      if (!button) return;
      button.className = on ? button.getAttribute("data-active-class") : button.getAttribute("data-idle-class");
      show(iconEls.on, on);
      show(iconEls.off, !on);
      setText(labelEl, on ? onLabel : offLabel);
    }

    function renderControls() {
      var hasAudio = Boolean(state.localStream && state.localStream.getAudioTracks().length);
      var hasVideo = Boolean(state.localStream && state.localStream.getVideoTracks().length);

      var micButton = qs("[data-room-mic]");
      applyToggle(
        micButton,
        { on: qs("[data-room-mic-on]"), off: qs("[data-room-mic-off]") },
        qs("[data-room-mic-label]"),
        state.micOn,
        "Mic on",
        "Mic off",
      );
      if (micButton) micButton.disabled = !hasAudio;

      var camButton = qs("[data-room-camera]");
      applyToggle(
        camButton,
        { on: qs("[data-room-camera-on]"), off: qs("[data-room-camera-off]") },
        qs("[data-room-camera-label]"),
        state.cameraOn,
        "Camera on",
        "Camera off",
      );
      if (camButton) camButton.disabled = !hasVideo;

      renderPeerStatus();

      var ended = state.room && state.room.status === "ended";
      var live = bothPresent();

      var sendButton = qs("[data-room-send]");
      if (sendButton) {
        sendButton.textContent = state.channel === "note" ? "Send" : "File";
        sendButton.disabled = !state.draft.trim() || state.sending;
      }

      var benchButton = qs("[data-room-bench]");
      if (benchButton) benchButton.disabled = state.judgeThinking || !live;

      var deliverButton = qs("[data-room-deliver]");
      if (deliverButton) {
        deliverButton.disabled = state.ending || !live || state.messages.length === 0;
        setText(qs("[data-room-ruling-label]"), state.ending ? "Bench is ruling…" : "Deliver ruling & end");
      }

      // Channel control
      applyPressed(qsa("button", qs("[data-room-channel]")), function (button) {
        return button.getAttribute("data-channel-value") === state.channel;
      });
      if (draftEl) {
        draftEl.setAttribute("aria-label", state.channel === "note" ? "Your note" : "Your submission");
        draftEl.setAttribute(
          "placeholder",
          state.channel === "note"
            ? "Type a quick note to your opponent…"
            : "Type a submission to the court…",
        );
      }

      show(qs("[data-room-ended]"), ended);
      show(qs("[data-room-composer]"), !ended);
    }

    function renderInvite() {
      show(qs("[data-room-invite]"), !bothPresent());
      var urlEl = qs("[data-room-invite-url]");
      if (urlEl && !urlEl.textContent) {
        urlEl.textContent = window.location.origin + "/live/" + roomId;
      }
    }

    function renderRuling() {
      var room = state.room;
      var ended = room && room.status === "ended";
      var card = qs("[data-room-ruling-card]");
      if (ended && room.ruling) {
        setText(qs("[data-room-ruling-text]"), room.ruling);
        show(card, true);
      } else {
        show(card, false);
      }
    }

    function renderMessages() {
      var list = qs("[data-room-messages]");
      var loadingText = qs("[data-room-messages-loading]");
      var emptyText = qs("[data-room-messages-empty]");

      setText(qs("[data-room-count]"), state.messages.length);

      show(loadingText, !state.loaded);
      show(emptyText, state.loaded && state.messages.length === 0);
      show(list, state.loaded && state.messages.length > 0);
      if (!list) return;

      list.innerHTML = "";
      state.messages.forEach(function (message) {
        list.appendChild(messageRow(message));
      });

      if (state.judgeThinking) {
        var thinking = document.createElement("li");
        thinking.className = "text-[0.8rem] italic text-tertiary";
        thinking.textContent = "The bench is considering…";
        list.appendChild(thinking);
      }

      var scroll = qs("[data-room-scroll]");
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
    }

    function messageRow(message) {
      if (message.kind === "system") {
        var sys = document.createElement("li");
        sys.className = "flex items-center gap-3 py-1";
        var l1 = document.createElement("span");
        l1.className = "h-px flex-1 bg-[var(--hairline)]";
        var txt = document.createElement("span");
        txt.className = "shrink-0 text-[0.72rem] text-tertiary";
        txt.textContent = message.text;
        var l2 = document.createElement("span");
        l2.className = "h-px flex-1 bg-[var(--hairline)]";
        sys.appendChild(l1);
        sys.appendChild(txt);
        sys.appendChild(l2);
        return sys;
      }

      if (message.kind === "judge") {
        var judge = document.createElement("li");
        judge.className =
          "flex gap-3 rounded-xl border border-[color-mix(in_oklab,var(--accent)_34%,transparent)] bg-[var(--accent-soft)] px-4 py-3";
        var icon = document.createElement("span");
        icon.className = "mt-0.5 text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))]";
        icon.innerHTML = SVG.gavel;
        var body = document.createElement("div");
        body.className = "flex flex-col gap-1";
        var label = document.createElement("span");
        label.className =
          "text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color-mix(in_oklab,var(--accent)_78%,var(--text-primary))]";
        label.textContent = "The Bench";
        var text = document.createElement("p");
        text.className = "text-pretty text-[0.9rem] leading-relaxed text-primary";
        text.textContent = message.text;
        body.appendChild(label);
        body.appendChild(text);
        judge.appendChild(icon);
        judge.appendChild(body);
        return judge;
      }

      var isChat = message.kind === "chat";
      var row = document.createElement("li");
      row.className = "flex flex-col gap-1";
      var head = document.createElement("span");
      head.className = "flex items-center gap-2 text-[0.72rem] text-tertiary";
      if (message.side) {
        head.appendChild(badgeEl(message.side === "petitioner" ? "accent" : "neutral", SIDE_SHORT[message.side] || message.side));
      }
      var author = document.createElement("span");
      author.className = "font-medium text-secondary";
      author.textContent = message.authorLabel;
      var kindNote = document.createElement("span");
      kindNote.className = "italic";
      kindNote.textContent = isChat ? "aside" : "on the record";
      head.appendChild(author);
      head.appendChild(kindNote);

      var body2 = document.createElement("p");
      body2.className =
        "rounded-xl px-3.5 py-2.5 text-[0.88rem] leading-relaxed " +
        (isChat
          ? "border border-hairline bg-[var(--surface-glass-subtle)] text-secondary"
          : "bg-[var(--surface-sunken)] text-primary");
      body2.textContent = message.text;

      row.appendChild(head);
      row.appendChild(body2);
      return row;
    }

    function renderFooterNote() {
      var room = state.room;
      var ended = room && room.status === "ended";
      var me = meParticipant();
      setText(qs("[data-room-footer-side]"), me ? SIDE_LABELS[me.side] || "your side" : "your side");
      show(qs("[data-room-footer-note]"), !ended);
    }

    /* ---------------- courtroom brief ---------------- */

    /* The brief greets counsel when they take a seat and can be reopened from
       the controls at any time. It only sets the seat-specific line; the rest
       of the copy is the same for both sides. */
    function renderBrief() {
      var me = meParticipant();
      var side = me && me.side ? SIDE_SHORT[me.side] || me.side : "counsel";
      setText(qs("[data-brief-side]"), side);
    }

    function setBriefOpen(open) {
      if (!briefModal) return;
      briefModal.className = open
        ? briefModal.getAttribute("data-open-class")
        : briefModal.getAttribute("data-closed-class");
      state.briefOpen = open;
    }

    /* ---------------- boot ---------------- */

    function start() {
      show(loadingPanel, false);
      show(noseatPanel, false);
      show(seatedPanel, true);
      render();
      renderTimer();
      if (!timerHandle) timerHandle = window.setInterval(renderTimer, 1000);
      tick();
      requestMedia();
      /* Counsel reads the brief before the moot opens. */
      setBriefOpen(true);
    }

    // Wire controls that never change.
    var micButton = qs("[data-room-mic]");
    if (micButton) micButton.addEventListener("click", toggleMic);
    var camButton = qs("[data-room-camera]");
    if (camButton) camButton.addEventListener("click", toggleCamera);

    qsa("[data-room-voice]").forEach(function (el) { el.addEventListener("click", toggleVoice); });
    qsa("[data-room-copy]").forEach(function (el) { el.addEventListener("click", copyInvite); });
    qsa("[data-room-send]").forEach(function (el) { el.addEventListener("click", send); });
    qsa("[data-room-bench]").forEach(function (el) { el.addEventListener("click", askBench); });
    qsa("[data-room-deliver]").forEach(function (el) { el.addEventListener("click", deliverRuling); });
    qsa("[data-room-leave]").forEach(function (el) { el.addEventListener("click", leave); });

    if (briefOpenBtn) briefOpenBtn.addEventListener("click", function () { setBriefOpen(true); });
    briefCloseBtns.forEach(function (button) {
      button.addEventListener("click", function () { setBriefOpen(false); });
    });
    if (briefBackdrop) briefBackdrop.addEventListener("click", function () { setBriefOpen(false); });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && state.briefOpen) setBriefOpen(false);
    });

    qsa("[data-channel-value]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.channel = button.getAttribute("data-channel-value");
        renderControls();
      });
    });

    if (draftEl) {
      draftEl.addEventListener("input", function () {
        state.draft = draftEl.value || "";
        var sendButton = qs("[data-room-send]");
        if (sendButton) sendButton.disabled = !state.draft.trim() || state.sending;
      });
      draftEl.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          send();
        }
      });
    }

    window.addEventListener("beforeunload", function () {
      if (pollTimer) window.clearTimeout(pollTimer);
      if (timerHandle) window.clearInterval(timerHandle);
      if (peerObj) peerObj.sayBye();
    });

    if (state.seat === undefined) {
      render();
    } else if (state.seat === null) {
      render();
      loadPeek();
    } else {
      start();
    }
  }

  /* ------------------------------------------------------------------ */

  function boot() {
    initLobby();
    initRoom();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
