/* Q-PROTOKOL - The Brass Gate: copy, proof gauge, videos, gate gear, entry gate, YouTube stage and dock. */
(function () {
  "use strict";

  document.documentElement.classList.remove("no-js");

  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var still = function () { return !!(reduce && reduce.matches); };
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* Copy buttons */
  var status = document.getElementById("copy-status");

  function announce(msg) {
    if (!status) return;
    status.textContent = "";
    window.setTimeout(function () { status.textContent = msg; }, 40);
  }

  function fallbackCopy(text) {
    var prev = document.activeElement;
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:-1000px;opacity:0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(area);
    if (prev && prev.focus) prev.focus();
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        if (fallbackCopy(text)) return;
        throw new Error("copy failed");
      });
    }
    return new Promise(function (resolve, reject) {
      if (fallbackCopy(text)) resolve(); else reject(new Error("copy failed"));
    });
  }

  each(document.querySelectorAll("[data-copy]"), function (btn) {
    var state = btn.querySelector(".copy-state");
    var cmd = btn.closest(".cmd");
    var idle = btn.getAttribute("data-idle-label") || "Copy command";
    var done = btn.getAttribute("data-done-label") || "Copied";
    var fail = btn.getAttribute("data-fail-label") || "Copy failed";
    var timer = 0;

    function setState(text, kind) {
      if (state) state.textContent = text;
      btn.classList.toggle("is-copied", kind === "done");
      btn.classList.toggle("is-error", kind === "error");
      if (cmd) cmd.classList.toggle("is-copied", kind === "done");
      btn.setAttribute("aria-label", kind === "done" ? done : kind === "error" ? fail : idle);
    }

    btn.addEventListener("click", function () {
      var sel = btn.getAttribute("data-copy-target");
      var target = sel ? document.querySelector(sel) : cmd ? cmd.querySelector("pre code") : null;
      if (!target) return;
      var text = target.textContent.replace(/\r\n/g, "\n").replace(/\s+$/, "");
      copyText(text).then(function () {
        setState("Copied", "done");
        announce("Command copied to clipboard.");
        window.clearTimeout(timer);
        timer = window.setTimeout(function () { setState("Copy", "idle"); }, 1600);
      }).catch(function () {
        setState("Copy failed", "error");
        announce("Copy failed. Select the command and copy it manually.");
        window.clearTimeout(timer);
        timer = window.setTimeout(function () { setState("Copy", "idle"); }, 3200);
      });
    });
  });

  /* Gate gauge: follows the gate demo video timeline instead of page scroll. */
  var gauge = document.getElementById("proofGauge");
  var needle = document.getElementById("proofNeedle");
  var note = document.getElementById("gaugeNote");
  var gateVideo = document.getElementById("gateVideo");

  if (gauge && needle) {
    var GATE_ANGLE = 104;
    var LOW_ANGLE = -112;
    // Measured from gate.webm: the FAIL line appears at 3.3s and the commit passes at 9.5s.
    var GAUGE_FAIL_AT = 3.3;
    var GAUGE_PASS_AT = 9.5;
    var gaugeState = "locked";
    var gaugeInteracted = false;
    var gaugeRaf = 0;

    var applyGauge = function (state) {
      if (state === gaugeState) return;
      gaugeState = state;
      var passed = state === "passed";
      var failed = state === "violation";
      var staged = state === "staged";
      needle.style.transform = "rotate(" + (passed ? GATE_ANGLE : LOW_ANGLE).toFixed(1) + "deg)";
      gauge.classList.toggle("is-gate", passed);
      gauge.classList.toggle("is-fail", failed);
      if (note) note.textContent = passed ? "gate passed" : failed ? "violation" : staged ? "staged" : "gate locked";
      gauge.setAttribute("aria-label", passed
        ? "Gate proof gauge: gate passed, commit allowed"
        : failed
          ? "Gate proof gauge: violation, commit blocked"
          : staged
            ? "Gate proof gauge: staged, checks not run yet"
            : "Gate proof gauge: gate locked");
    };

    var gaugeStateFor = function (t) {
      if (t >= GAUGE_PASS_AT) return "passed";
      if (t >= GAUGE_FAIL_AT) return "violation";
      return "staged";
    };

    var syncGauge = function () {
      if (!gateVideo) {
        applyGauge(still() && !gaugeInteracted ? "locked" : gaugeStateFor(0));
        return;
      }
      if (still() && !gaugeInteracted) {
        applyGauge("locked");
        return;
      }
      applyGauge(gaugeStateFor(gateVideo.currentTime || 0));
    };

    var gaugeTick = function () {
      gaugeRaf = 0;
      if (!gateVideo) return;
      syncGauge();
      if (!gateVideo.paused && !gateVideo.ended) gaugeRaf = window.requestAnimationFrame(gaugeTick);
    };

    if (gateVideo) {
      gateVideo.addEventListener("play", function () {
        gaugeInteracted = true;
        if (!gaugeRaf) gaugeRaf = window.requestAnimationFrame(gaugeTick);
      });
      gateVideo.addEventListener("timeupdate", syncGauge);
      gateVideo.addEventListener("seeked", syncGauge);
      gateVideo.addEventListener("seeking", syncGauge);
      gateVideo.addEventListener("pause", syncGauge);
      gateVideo.addEventListener("ended", syncGauge);
      gateVideo.addEventListener("loadedmetadata", syncGauge);
    }
    if (still()) {
      // Static default from markup: GATE, gate locked.
      applyGauge("locked");
    } else {
      syncGauge();
    }
    if (reduce && reduce.addEventListener) {
      reduce.addEventListener("change", function () {
        if (still() && !gaugeInteracted) applyGauge("locked");
        else syncGauge();
      });
    }
  }

  /* Videos: poster without JS; autoplay in view unless reduced motion; manual toggle. */
  /* Demo loops start only once the gate is open, so nothing downloads behind the overlay. */
  var demoVideosStarted = false;
  function initDemoVideos() {
    if (demoVideosStarted) return;
    demoVideosStarted = true;
    each(document.querySelectorAll("video[data-viz]"), function (video) {
      var toggle = document.querySelector('[data-viz-toggle="' + video.id + '"]');
      var label = toggle ? toggle.querySelector(".viz-text") : null;
      var inView = false;
      var userPaused = false;

      function sync(playing) {
        if (!toggle) return;
        toggle.classList.toggle("is-playing", playing);
        toggle.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
        if (label) label.textContent = playing ? "Pause" : "Play";
      }

      function play() {
        if (!video.paused) return;
        var attempt = video.play();
        if (attempt && attempt.catch) attempt.catch(function () { sync(false); });
      }

      function tryPlay() {
        if (inView && !userPaused && !still()) play();
      }

      video.muted = true;
      video.addEventListener("play", function () { sync(true); });
      video.addEventListener("pause", function () { sync(false); });

      if (toggle) {
        toggle.addEventListener("click", function () {
          if (video.paused) {
            userPaused = false;
            play();
          } else {
            userPaused = true;
            video.pause();
          }
        });
      }

      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
          each(entries, function (e) {
            if (e.target !== video) return;
            inView = e.isIntersecting;
            if (inView) tryPlay();
            else if (!video.paused) video.pause();
          });
        }, { threshold: 0.35 });
        io.observe(video);
      } else {
        inView = true;
        tryPlay();
      }

      if (reduce && reduce.addEventListener) {
        reduce.addEventListener("change", function () {
          if (still()) {
            if (!video.paused) video.pause();
          } else {
            tryPlay();
          }
        });
      }
    });
    initLifecycleFlow();
  }

  /* Lifecycle flow: steps along the commit lifecycle once the gate opens; pauses off-screen or on hidden tabs. */
  var flowStarted = false;
  function initLifecycleFlow() {
    if (flowStarted) return;
    flowStarted = true;
    var flow = document.getElementById("lifecycleFlow");
    var toggle = document.getElementById("flowToggle");
    if (!flow) return;
    var label = toggle ? toggle.querySelector(".viz-text") : null;
    var nodes = flow.querySelectorAll("[data-node]");
    var edges = flow.querySelectorAll("[data-edge]");
    var steps = [
      { node: "init", edge: "e-init-verify", ms: 750 },
      { node: "verify", edge: "e-verify-check", ms: 750 },
      { node: "check", edge: "", ms: 800 },
      { node: "violation", edge: "e-check-violation", ms: 1000 },
      { node: "blocked", edge: "e-violation-blocked", ms: 1100 },
      { node: "check", edge: "e-blocked-check", ms: 1050 },
      { node: "commit", edge: "e-check-ok", ms: 1050 },
      { node: "handoff", edge: "e-commit-handoff", ms: 1000 },
      { node: "handoff", edge: "e-loop", ms: 1300 }
    ];
    var step = 0;
    var timer = 0;
    var running = false;
    var started = false;
    var manual = false;
    var userPaused = false;
    var inView = false;

    function applyStep(index) {
      var doneNodes = {};
      var doneEdges = {};
      for (var i = 0; i < index; i++) {
        if (steps[i].node) doneNodes[steps[i].node] = true;
        if (steps[i].edge) doneEdges[steps[i].edge] = true;
      }
      var current = steps[index];
      each(nodes, function (n) {
        var id = n.getAttribute("data-node");
        n.classList.toggle("is-active", id === current.node);
        n.classList.toggle("is-done", !!doneNodes[id] && id !== current.node);
      });
      each(edges, function (e) {
        var id = e.getAttribute("data-edge");
        var active = id === current.edge;
        e.classList.toggle("is-active", active);
        e.classList.toggle("is-done", !active && !!doneEdges[id]);
      });
    }

    function clearSteps() {
      each(nodes, function (n) { n.classList.remove("is-active", "is-done"); });
      each(edges, function (e) { e.classList.remove("is-active", "is-done"); });
    }

    function syncToggle() {
      if (!toggle) return;
      toggle.classList.toggle("is-playing", running);
      toggle.setAttribute("aria-label", running ? "Pause lifecycle flow" : "Play lifecycle flow");
      if (label) label.textContent = running ? "Pause" : "Play";
    }

    function stopFlow() {
      running = false;
      window.clearTimeout(timer);
      timer = 0;
    }

    function advance() {
      timer = 0;
      if (!running) return;
      step = (step + 1) % steps.length;
      applyStep(step);
      timer = window.setTimeout(advance, steps[step].ms);
    }

    function playFlow() {
      if (running) return;
      running = true;
      flow.classList.add("is-running");
      applyStep(step);
      timer = window.setTimeout(advance, steps[step].ms);
    }

    function viewportVisible() {
      var rect = flow.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      return rect.bottom > 0 && rect.top < vh;
    }

    function maybeRun() {
      var allowed = started && inView && !document.hidden && !userPaused;
      if (allowed && !running) playFlow();
      else if (!allowed && running) stopFlow();
      syncToggle();
    }

    if (toggle) {
      toggle.addEventListener("click", function () {
        if (running) {
          userPaused = true;
          stopFlow();
          syncToggle();
        } else {
          userPaused = false;
          started = true;
          manual = true;
          inView = inView || viewportVisible();
          maybeRun();
        }
      });
    }

    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        each(entries, function (entry) {
          if (entry.target !== flow) return;
          inView = entry.isIntersecting;
          maybeRun();
        });
      }, { threshold: 0.15 });
      io.observe(flow);
    } else {
      inView = viewportVisible();
    }

    document.addEventListener("visibilitychange", maybeRun);

    if (reduce && reduce.addEventListener) {
      reduce.addEventListener("change", function () {
        if (still() && !manual) {
          // Back to the static success state when motion is reduced before any manual Play.
          started = false;
          userPaused = false;
          stopFlow();
          clearSteps();
          flow.classList.remove("is-running");
          syncToggle();
        } else {
          maybeRun();
        }
      });
    }

    // Static success state first; auto play only after the gate opens and the hero is in view.
    clearSteps();
    flow.classList.remove("is-running");
    inView = viewportVisible();
    if (!still()) {
      started = true;
      maybeRun();
    } else {
      syncToggle();
    }
  }

  /* Brass gate: entry overlay, scroll lock, YouTube stage and audio dock. */
  var brassGate = document.getElementById("brassGate");
  var gateEnter = document.getElementById("gateEnter");
  var adFrame = document.getElementById("adFrame");
  var adPoster = document.getElementById("adPoster");
  var adStage = document.getElementById("bgStage");
  var adDock = document.getElementById("stageDock");

  if (brassGate && gateEnter && adFrame && adStage) {
    var root = document.documentElement;
    var YT_VIDEO_ID = "_FtE0S-IyY0";
    var YT_API_URL = "https://www.youtube.com/iframe_api";
    var YT_HOST = "https://www.youtube-nocookie.com";
    var AD_POSTER = "https://i.ytimg.com/vi/" + YT_VIDEO_ID + "/maxresdefault.jpg";
    var OPEN_MS = 1100;
    var RATTLE_MS = 1000;
    var OPEN_GUARD_MS = 400;
    var PLAY_TIMEOUT_MS = 3000;
    var READY_TIMEOUT_MS = 6000;
    var BUFFER_TIMEOUT_MS = 7000;
    var mainEl = document.getElementById("main");
    var muteBtn = document.getElementById("adMute");
    var volEl = document.getElementById("adVolume");
    var pauseBtn = document.getElementById("adPause");
    var muteText = muteBtn ? muteBtn.querySelector(".dock-text") : null;
    var pauseText = pauseBtn ? pauseBtn.querySelector(".dock-text") : null;
    var lockEls = [document.querySelector(".skip"), document.querySelector(".site-header"), mainEl, document.querySelector(".site-footer"), adDock];
    var startState = window.__brassGate || {};
    var savedHash = typeof startState.hash === "string" ? startState.hash : (location.hash || "");

    var opened = false;
    var opening = false;
    var userPaused = false;
    var autoPaused = false;
    var fallback = false;
    var muted = false;
    var volume = 1;
    var lastVol = 1;
    var openTimer = 0;
    var rattleTimer = 0;
    var guardTimer = 0;
    var shieldTimer = 0;
    var clickGuardUntil = 0;
    var shieldEl = null;

    // YouTube player state: dock labels never rely on aria-pressed.
    var player = null;
    var playerMade = false;
    var playerReady = false;
    var playerFailed = false;
    var apiLoading = false;
    var apiFailed = false;
    var ytState = -1;
    var wantPlay = false;
    var playPending = false;
    var playStarted = false;
    var playTimer = 0;
    var posterLoaded = false;

    function jumpTo(y) {
      // Instant scroll: bypass the smooth scroll-behavior used after the gate.
      try { window.scrollTo({ top: y, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, y); }
    }

    function dataSaver() {
      var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      return !!(conn && (conn.saveData || /^(slow-)?2g$/.test(conn.effectiveType || "")));
    }

    function setLock(on) {
      root.classList.toggle("gate-closed", on);
      each(lockEls, function (el) {
        if (!el) return;
        if (on) el.setAttribute("inert", "");
        else el.removeAttribute("inert");
      });
    }

    function isPlaying() {
      return !fallback && (playPending || ytState === 1 || ytState === 3);
    }

    function syncDock() {
      // Labels name the next action and always contain the visible text (no aria-pressed toggles).
      var silent = muted || volume === 0;
      var playing = isPlaying();
      if (muteBtn) {
        muteBtn.setAttribute("aria-label", silent ? "Unmute background audio" : "Mute background audio");
        muteBtn.classList.toggle("is-muted", silent);
        if (muteText) muteText.textContent = silent ? "Unmute" : "Mute";
      }
      if (pauseBtn) {
        pauseBtn.setAttribute("aria-label", playing ? "Pause background video" : "Play background video");
        pauseBtn.classList.toggle("is-playing", playing);
        if (pauseText) pauseText.textContent = playing ? "Pause" : "Play";
      }
      if (adDock) adDock.classList.toggle("is-fallback", fallback && !playing);
    }

    function setPoster(on) {
      adStage.classList.toggle("is-poster", !!on);
      if (on && adPoster && !posterLoaded) {
        posterLoaded = true;
        adPoster.addEventListener("load", function () { adStage.classList.remove("is-poster-missing"); });
        adPoster.addEventListener("error", function () { adStage.classList.add("is-poster-missing"); });
        adPoster.src = AD_POSTER;
      }
    }

    function hardenIframe(iframe) {
      // The background player must never take focus, clicks or screen reader focus.
      if (!iframe) return;
      iframe.setAttribute("aria-hidden", "true");
      iframe.setAttribute("tabindex", "-1");
      iframe.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
    }

    function clearPlayTimer() {
      window.clearTimeout(playTimer);
      playTimer = 0;
    }

    function armPlayTimer(ms) {
      clearPlayTimer();
      playTimer = window.setTimeout(function () {
        playTimer = 0;
        if (!wantPlay || userPaused || autoPaused || fallback) return;
        if (ytState === 1) return;
        if (ytState === 3 && playStarted) return;
        enterFallback();
      }, ms);
    }

    function enterFallback() {
      // Poster plus explicit Play in the dock; no thrown errors and no retry loop.
      clearPlayTimer();
      playPending = false;
      playStarted = false;
      wantPlay = false;
      autoPaused = false;
      fallback = true;
      setPoster(true);
      syncDock();
    }

    function applyAudioState() {
      if (!player || !playerReady) return;
      try {
        player.setVolume(Math.round(volume * 100));
        if (muted || volume === 0) player.mute();
        else player.unMute();
      } catch (e) { /* keep dock state */ }
    }

    function startPlayerNow() {
      // Called straight from the ENTER click when ready so unMute/setVolume/playVideo stay in the gesture.
      if (!player || !playerReady) return false;
      try {
        if (muted || volume === 0) player.mute();
        else player.unMute();
        player.setVolume(Math.round(volume * 100));
        player.playVideo();
        return true;
      } catch (e) {
        return false;
      }
    }

    function onPlayerReady() {
      playerReady = true;
      hardenIframe(document.getElementById("adFrame"));
      hardenIframe(player && player.getIframe ? player.getIframe() : null);
      if (!opened && !opening) {
        // Preloaded behind the gate: wait for the ENTER click.
        syncDock();
        return;
      }
      if (wantPlay && !userPaused && !fallback && !autoPaused) {
        if (!startPlayerNow()) {
          enterFallback();
          return;
        }
        armPlayTimer(PLAY_TIMEOUT_MS);
      }
      syncDock();
    }

    function onYtStateChange(e) {
      var state = e && typeof e.data === "number" ? e.data : -1;
      ytState = state;
      if (state === 1) {
        if (userPaused || autoPaused) {
          syncDock();
          return;
        }
        playStarted = true;
        playPending = false;
        clearPlayTimer();
        fallback = false;
        playerFailed = false;
        autoPaused = false;
        wantPlay = true;
        setPoster(false);
      } else if (state === 3) {
        playPending = false;
        if (fallback || !wantPlay || userPaused || autoPaused) {
          syncDock();
          return;
        }
        playerFailed = false;
        // Buffering counts as playing for the dock, but fall back if frames never start.
        if (playStarted) clearPlayTimer();
        else armPlayTimer(BUFFER_TIMEOUT_MS);
      } else if (state === 2 || state === 5 || state === 0) {
        playPending = false;
        if (state === 0 && wantPlay && !userPaused && !fallback && !autoPaused) {
          // Loop guard: restart from zero if loop+playlist did not repeat.
          try {
            player.seekTo(0, true);
            player.playVideo();
            playPending = true;
            playStarted = false;
            armPlayTimer(PLAY_TIMEOUT_MS);
          } catch (err) {
            enterFallback();
          }
        }
      }
      syncDock();
    }

    function onYtError() {
      playerFailed = true;
      if (opened || opening) enterFallback();
    }

    function onYtAutoplayBlocked() {
      if (userPaused || autoPaused || !(opened || opening)) return;
      enterFallback();
    }

    window.onYouTubeIframeAPIReady = function () {
      apiLoading = false;
      if (playerMade && !player) createPlayer();
    };

    function createPlayer() {
      if (player) return;
      if (!window.YT || !window.YT.Player) {
        apiFailed = true;
        if (opened || opening) enterFallback();
        return;
      }
      var target = document.getElementById("adFrame");
      if (!target) {
        playerMade = false;
        if (opened || opening) enterFallback();
        return;
      }
      var vars = {
        controls: 0,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        rel: 0,
        iv_load_policy: 3,
        playsinline: 1,
        loop: 1,
        playlist: YT_VIDEO_ID,
        autoplay: 0,
        mute: 0,
        cc_load_policy: 0,
        enablejsapi: 1
      };
      if (location.protocol === "http:" || location.protocol === "https:") vars.origin = location.origin;
      try {
        player = new window.YT.Player("adFrame", {
          host: YT_HOST,
          videoId: YT_VIDEO_ID,
          playerVars: vars,
          events: {
            onReady: onPlayerReady,
            onStateChange: onYtStateChange,
            onError: onYtError,
            onAutoplayBlocked: onYtAutoplayBlocked
          }
        });
        hardenIframe(document.getElementById("adFrame"));
        hardenIframe(player.getIframe ? player.getIframe() : null);
      } catch (e) {
        player = null;
        playerFailed = true;
        if (opened || opening) enterFallback();
      }
    }

    function ensurePlayer() {
      if (player || playerMade) return;
      playerMade = true;
      if (window.YT && window.YT.Player) {
        createPlayer();
        return;
      }
      if (apiFailed || apiLoading) return;
      apiLoading = true;
      var s = document.createElement("script");
      s.src = YT_API_URL;
      s.async = true;
      s.onerror = function () {
        apiLoading = false;
        apiFailed = true;
        if (opened || opening) enterFallback();
      };
      document.head.appendChild(s);
    }

    function startFromControl() {
      // Explicit Play from the poster or after an error; retries by rebuilding a destroyed player once.
      userPaused = false;
      autoPaused = false;
      wantPlay = true;
      playPending = true;
      playStarted = false;
      fallback = false;
      clearPlayTimer();
      if (playerFailed) {
        if (player) {
          try { if (typeof player.destroy === "function") player.destroy(); } catch (e) { /* ignore */ }
        }
        var oldFrame = document.getElementById("adFrame");
        if (oldFrame && oldFrame.tagName === "IFRAME" && oldFrame.parentNode) oldFrame.parentNode.removeChild(oldFrame);
        player = null;
        playerReady = false;
        playerFailed = false;
        playerMade = false;
        if (!document.getElementById("adFrame")) {
          var frame = document.createElement("div");
          frame.id = "adFrame";
          adStage.insertBefore(frame, adPoster || null);
        }
      }
      if (apiFailed) {
        userPaused = true;
        wantPlay = false;
        playPending = false;
        fallback = true;
        syncDock();
        return;
      }
      syncDock();
      if (player && playerReady) {
        if (!startPlayerNow()) enterFallback();
        else armPlayTimer(PLAY_TIMEOUT_MS);
      } else {
        ensurePlayer();
        armPlayTimer(READY_TIMEOUT_MS);
      }
    }

    function onEnterClick() {
      if (opening || opened) return;
      opening = true;
      window.clearTimeout(rattleTimer);
      brassGate.classList.remove("is-rattled");
      brassGate.classList.add("is-opening");
      if (!still() && !dataSaver() && !playerFailed && !apiFailed) {
        // Synchronous user-gesture start: full volume, poster, player methods in the click tick.
        muted = false;
        volume = 1;
        lastVol = 1;
        if (volEl) volEl.value = "100";
        userPaused = false;
        autoPaused = false;
        fallback = false;
        wantPlay = true;
        playPending = true;
        playStarted = false;
        clearPlayTimer();
        setPoster(true);
        if (player && playerReady) {
          if (!startPlayerNow()) enterFallback();
          else armPlayTimer(PLAY_TIMEOUT_MS);
        } else {
          ensurePlayer();
          armPlayTimer(READY_TIMEOUT_MS);
        }
      } else {
        // Reduced motion, data saver or player failure: poster only until the user asks for Play.
        userPaused = false;
        wantPlay = false;
        playPending = false;
        playStarted = false;
        fallback = true;
        clearPlayTimer();
        setPoster(true);
      }
      syncDock();
      if (still()) finishOpen();
      else openTimer = window.setTimeout(finishOpen, OPEN_MS);
    }

    function armClickGuard() {
      // Swallow the second click/tap of a double click: with reduced motion the gate is gone in an instant.
      clickGuardUntil = Date.now() + OPEN_GUARD_MS;
      if (shieldEl) {
        shieldEl.classList.add("is-on");
        window.clearTimeout(shieldTimer);
        shieldTimer = window.setTimeout(function () { shieldEl.classList.remove("is-on"); }, OPEN_GUARD_MS);
      }
      window.clearTimeout(guardTimer);
      guardTimer = window.setTimeout(function () { clickGuardUntil = 0; }, OPEN_GUARD_MS + 80);
    }

    function onClickGuard(e) {
      if (opened && e.detail > 1 && Date.now() < clickGuardUntil) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      }
    }

    function refocusEnter() {
      if (opened || document.activeElement === gateEnter) return;
      try { gateEnter.focus({ preventScroll: true }); } catch (e) { gateEnter.focus(); }
    }

    function refocusEnterSoon() {
      if (window.requestAnimationFrame) window.requestAnimationFrame(refocusEnter);
      window.setTimeout(refocusEnter, 0);
    }

    function finishOpen() {
      if (opened) return;
      window.clearTimeout(openTimer);
      opened = true;
      opening = false;
      document.removeEventListener("keydown", onKeydown, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("scroll", pinTop, true);
      window.removeEventListener("load", onWindowLoad);
      window.removeEventListener("wheel", rattle);
      window.removeEventListener("touchmove", rattle);
      brassGate.classList.remove("is-opening", "is-rattled");
      brassGate.hidden = true;
      setLock(false);
      if (document.body) document.body.scrollTop = 0;
      root.scrollTop = 0;
      var target = null;
      if (savedHash && savedHash.length > 1) {
        var id = savedHash.slice(1);
        try { id = decodeURIComponent(id); } catch (e) { id = savedHash.slice(1); }
        target = document.getElementById(id);
      }
      if (mainEl && mainEl.focus) {
        try { mainEl.focus({ preventScroll: true }); } catch (e) { mainEl.focus(); }
      }
      var prevBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      if (target && target.scrollIntoView) target.scrollIntoView({ block: "start" });
      else jumpTo(0);
      root.style.scrollBehavior = prevBehavior;
      armClickGuard();
      syncDock();
      initDemoVideos();
    }

    function pinTop() {
      // While the gate is closed the page must stay at the top (fragment jumps can still scroll hidden boxes).
      if (opened || opening) return;
      var moved = false;
      if (document.body && document.body.scrollTop) { document.body.scrollTop = 0; moved = true; }
      if (root.scrollTop) { root.scrollTop = 0; moved = true; }
      if (window.scrollY || window.scrollX) { jumpTo(0); moved = true; }
      if (moved) refocusEnterSoon();
    }

    function onWindowLoad() {
      // Fragment jumps and load-time scroll restoration can blur ENTER; pin the top and refocus it.
      pinTop();
      refocusEnterSoon();
    }

    function rattle() {
      if (opening || opened || still()) return;
      brassGate.classList.remove("is-rattled");
      void brassGate.offsetWidth;
      brassGate.classList.add("is-rattled");
      window.clearTimeout(rattleTimer);
      rattleTimer = window.setTimeout(function () { brassGate.classList.remove("is-rattled"); }, RATTLE_MS);
    }

    function onKeydown(e) {
      if (opened) return;
      var key = e.key;
      var onEnter = e.target === gateEnter || document.activeElement === gateEnter;
      // Enter and Space on the focused ENTER button must click it natively.
      if (onEnter && (key === " " || key === "Spacebar" || key === "Enter")) return;
      if (key === " " || key === "Spacebar" || key === "PageDown" || key === "PageUp" || key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight" || key === "Home" || key === "End") {
        e.preventDefault();
        rattle();
        return;
      }
      if (key === "Tab") {
        e.preventDefault();
        gateEnter.focus();
        return;
      }
      if (key === "Enter") {
        // Enter anywhere else focuses ENTER and opens right away, no second press needed.
        e.preventDefault();
        gateEnter.focus();
        if (!opening && !opened) gateEnter.click();
      }
    }

    function onFocusIn(e) {
      if (!opened && e.target !== gateEnter) gateEnter.focus();
    }

    function onGateClick(e) {
      // Clicking the gate backdrop keeps focus trapped on ENTER.
      if (opened || opening || e.target === gateEnter) return;
      try { gateEnter.focus({ preventScroll: true }); } catch (err) { gateEnter.focus(); }
    }

    function saveState() {
      window.__brassGate = {
        hash: savedHash,
        opened: opened,
        scrollY: window.scrollY || root.scrollTop || 0
      };
    }

    gateEnter.addEventListener("click", onEnterClick);
    brassGate.addEventListener("click", onGateClick);

    if (muteBtn) {
      muteBtn.addEventListener("click", function () {
        if (muted || volume === 0) {
          if (volume === 0) {
            volume = lastVol || 1;
            if (volEl) volEl.value = String(Math.round(volume * 100));
          }
          muted = false;
        } else {
          muted = true;
        }
        applyAudioState();
        syncDock();
      });
    }

    if (volEl) {
      volEl.addEventListener("input", function () {
        var v = Number(volEl.value) / 100;
        if (isNaN(v)) return;
        v = Math.min(1, Math.max(0, v));
        volume = v;
        muted = v === 0;
        if (v > 0) lastVol = v;
        applyAudioState();
        syncDock();
      });
    }

    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        if (isPlaying()) {
          userPaused = true;
          wantPlay = false;
          playPending = false;
          playStarted = false;
          autoPaused = false;
          clearPlayTimer();
          ytState = 2;
          if (player && playerReady) {
            try { player.pauseVideo(); } catch (e) { /* dock already shows Play */ }
          }
          syncDock();
        } else {
          startFromControl();
        }
      });
    }

    document.addEventListener("visibilitychange", function () {
      if (!opened && !opening) return;
      if (document.hidden) {
        if (!userPaused && !fallback && isPlaying()) {
          autoPaused = true;
          playPending = false;
          playStarted = false;
          clearPlayTimer();
          ytState = 2;
          if (player && playerReady) {
            try { player.pauseVideo(); } catch (e) { /* resume will retry */ }
          }
          syncDock();
        }
      } else if (autoPaused) {
        autoPaused = false;
        if (!userPaused && !fallback && wantPlay) {
          playPending = true;
          playStarted = false;
          syncDock();
          if (player && playerReady) {
            if (!startPlayerNow()) enterFallback();
            else armPlayTimer(PLAY_TIMEOUT_MS);
          } else {
            ensurePlayer();
            armPlayTimer(READY_TIMEOUT_MS);
          }
        }
      }
    });

    window.addEventListener("wheel", rattle, { passive: true });
    window.addEventListener("touchmove", rattle, { passive: true });

    window.addEventListener("pagehide", saveState);
    window.addEventListener("pageshow", function (e) {
      if (!e.persisted) return;
      var st = window.__brassGate || {};
      if (st.opened && !opened) {
        opened = true;
        opening = false;
        window.clearTimeout(openTimer);
        document.removeEventListener("keydown", onKeydown, true);
        document.removeEventListener("focusin", onFocusIn);
        document.removeEventListener("scroll", pinTop, true);
        window.removeEventListener("load", onWindowLoad);
        window.removeEventListener("wheel", rattle);
        window.removeEventListener("touchmove", rattle);
        brassGate.classList.remove("is-opening", "is-rattled");
        brassGate.hidden = true;
        setLock(false);
        initDemoVideos();
      }
      if (typeof st.scrollY === "number") jumpTo(st.scrollY);
      if (shieldEl) {
        window.clearTimeout(shieldTimer);
        shieldEl.classList.remove("is-on");
      }
      syncDock();
    });

    shieldEl = document.createElement("span");
    shieldEl.className = "gate-shield";
    shieldEl.setAttribute("aria-hidden", "true");
    // Keep focus on <main> when the second click of a double click lands on the shield.
    shieldEl.addEventListener("mousedown", function (e) { e.preventDefault(); });
    document.body.appendChild(shieldEl);

    document.addEventListener("keydown", onKeydown, true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("click", onClickGuard, true);
    document.addEventListener("scroll", pinTop, true);
    window.addEventListener("load", onWindowLoad);
    setLock(true);
    pinTop();
    syncDock();
    refocusEnter();
    refocusEnterSoon();
    // Load the API and embed the nocookie player behind the gate unless motion/data is reduced.
    if (!still() && !dataSaver()) ensurePlayer();
  } else {
    initDemoVideos();
  }

  /* Gate gear: spins and jams once when the FAIL readout enters the viewport. */
  var readout = document.querySelector(".gate-readout");
  if (readout && !still()) {
    if (!("IntersectionObserver" in window)) {
      readout.classList.add("is-live");
    } else {
      var gearIo = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            readout.classList.add("is-live");
            gearIo.disconnect();
            return;
          }
        }
      }, { threshold: 0.4 });
      gearIo.observe(readout);
    }
  }
})();
