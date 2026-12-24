/* Q-PROTOKOL - The Brass Gate: copy, BS meter, videos, lifecycle flow, gate gear, vault gate video, backdrop video and dock. */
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
        ? "BS meter: gate passed, commit allowed"
        : failed
          ? "BS meter: violation, commit blocked"
          : staged
            ? "BS meter: staged, checks not run yet"
            : "BS meter: gate locked");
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
      { node: "verify", edge: "e-verify-prove", ms: 750 },
      { node: "prove", edge: "e-prove-check", ms: 800 },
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

  /* Brass gate: vault gate video overlay, scroll lock, backdrop video and dock. */
  var brassGate = document.getElementById("brassGate");
  var gateEnter = document.getElementById("gateEnter");
  var gateIntroVideo = document.getElementById("gateOpenVideo");
  var adVideo = document.getElementById("adVideo");
  var adDock = document.getElementById("stageDock");

  if (brassGate && gateEnter && gateIntroVideo && adVideo) {
    var root = document.documentElement;
    var VIDEO_SRC = "assets/img/clockwork-loop.mp4?v=0.2.0";
    var REVEAL_MS = 1200;
    var RATTLE_MS = 1000;
    var OPEN_GUARD_MS = 400;
    var mainEl = document.getElementById("main");
    var pauseBtn = document.getElementById("adPause");
    var pauseText = pauseBtn ? pauseBtn.querySelector(".dock-text") : null;
    var lockEls = [document.querySelector(".skip"), document.querySelector(".site-header"), mainEl, document.querySelector(".site-footer"), adDock];
    var startState = window.__brassGate || {};
    var savedHash = typeof startState.hash === "string" ? startState.hash : (location.hash || "");

    var opened = false;
    var opening = false;
    var revealing = false;
    var userPaused = false;
    var autoPaused = false;
    var fallback = false;
    var mediaFailed = false;
    var srcSet = true;
    var gateFailed = false;
    var gateQuiet = still() || dataSaver();
    var rattleTimer = 0;
    var guardTimer = 0;
    var shieldTimer = 0;
    var gateTimer = 0;
    var revealTimer = 0;
    var clickGuardUntil = 0;
    var shieldEl = null;

    // Quiet gate (reduced motion or data saver): never play or download the vault video.
    if (gateQuiet) {
      gateIntroVideo.preload = "none";
      gateIntroVideo.removeAttribute("src");
      try { gateIntroVideo.load(); } catch (e) { /* poster only */ }
    }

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

    function syncDock() {
      // Labels name the next action and always contain the visible text (no aria-pressed toggles).
      var playing = !adVideo.paused && !adVideo.ended;
      if (pauseBtn) {
        pauseBtn.setAttribute("aria-label", playing ? "Pause background video" : "Play background video");
        pauseBtn.classList.toggle("is-playing", playing);
        if (pauseText) pauseText.textContent = playing ? "Pause" : "Play";
      }
      if (adDock) adDock.classList.toggle("is-fallback", (fallback || mediaFailed) && !playing);
    }

    function onPlayReject(err) {
      // Autoplay refused: keep the poster and let the explicit Play control start it.
      if (err && err.name === "AbortError") return;
      fallback = true;
      syncDock();
    }

    function requestPlay() {
      var attempt = adVideo.play();
      if (attempt && attempt.catch) attempt.catch(onPlayReject);
    }

    function setSource() {
      if (srcSet && adVideo.getAttribute("src")) return;
      adVideo.setAttribute("src", VIDEO_SRC);
      srcSet = true;
    }

    function startBackdrop() {
      // The muted clockwork loop starts only once the vault gate reveals the page.
      userPaused = false;
      autoPaused = false;
      if (mediaFailed) {
        mediaFailed = false;
        srcSet = false;
      }
      fallback = false;
      adVideo.muted = true;
      setSource();
      requestPlay();
      syncDock();
    }

    function startFromControl() {
      if (mediaFailed) {
        mediaFailed = false;
        fallback = false;
        srcSet = false;
      }
      adVideo.muted = true;
      setSource();
      userPaused = false;
      autoPaused = false;
      requestPlay();
      syncDock();
    }

    function onMediaError() {
      if (mediaFailed) return;
      mediaFailed = true;
      fallback = true;
      srcSet = false;
      userPaused = false;
      autoPaused = false;
      try {
        adVideo.removeAttribute("src");
        adVideo.load();
      } catch (e) { /* video stays on the poster */ }
      syncDock();
    }

    function beginReveal() {
      // Vault video finished: fade the black gate overlay out while the page appears.
      if (opened || revealing) return;
      revealing = true;
      window.clearTimeout(gateTimer);
      gateTimer = 0;
      startBackdrop();
      brassGate.classList.add("is-revealing");
      revealTimer = window.setTimeout(finishGate, REVEAL_MS);
    }

    function revealNow(withBackdrop) {
      // Error, refused play or quiet gate: reveal immediately with no blocking fade.
      if (opened || revealing) return;
      revealing = true;
      window.clearTimeout(gateTimer);
      gateTimer = 0;
      if (withBackdrop) {
        startBackdrop();
      } else {
        fallback = true;
        syncDock();
      }
      finishGate();
    }

    function onGateError() {
      gateFailed = true;
      if (opening && !opened && !revealing) revealNow(true);
    }

    function onGatePlayReject() {
      gateFailed = true;
      if (opening && !opened && !revealing) revealNow(true);
    }

    function armGateTimer() {
      window.clearTimeout(gateTimer);
      var duration = gateIntroVideo.duration;
      if (!isFinite(duration) || duration <= 0) duration = 8;
      gateTimer = window.setTimeout(function () {
        gateTimer = 0;
        if (opening && !opened && !revealing) beginReveal();
      }, Math.round(duration * 1000) + 400);
    }

    function onEnterClick() {
      if (opening || opened) return;
      window.clearTimeout(rattleTimer);
      brassGate.classList.remove("is-rattled");
      if (gateQuiet) {
        revealNow(false);
        return;
      }
      if (gateFailed) {
        revealNow(true);
        return;
      }
      opening = true;
      brassGate.classList.add("is-running");
      gateIntroVideo.muted = false;
      gateIntroVideo.volume = 1;
      try { gateIntroVideo.currentTime = 0; } catch (e) { /* first frame */ }
      armGateTimer();
      var attempt = null;
      try {
        attempt = gateIntroVideo.play();
      } catch (e) {
        onGatePlayReject();
        return;
      }
      if (attempt && attempt.catch) attempt.catch(onGatePlayReject);
    }

    function armClickGuard() {
      // Swallow the second click/tap of a double click after the gate is gone.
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

    function finishGate() {
      if (opened) return;
      window.clearTimeout(gateTimer);
      window.clearTimeout(revealTimer);
      gateTimer = 0;
      revealTimer = 0;
      opened = true;
      opening = false;
      revealing = false;
      document.removeEventListener("keydown", onKeydown, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("scroll", pinTop, true);
      window.removeEventListener("load", onWindowLoad);
      window.removeEventListener("wheel", rattle);
      window.removeEventListener("touchmove", rattle);
      document.removeEventListener("visibilitychange", onVisibility);
      brassGate.classList.remove("is-running", "is-revealing", "is-rattled");
      try { gateIntroVideo.pause(); } catch (e) { /* gate is done */ }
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

    function onVisibility() {
      if (!opened) return;
      if (document.hidden) {
        if (!userPaused && !adVideo.paused) {
          autoPaused = true;
          adVideo.pause();
          syncDock();
        }
      } else if (autoPaused) {
        autoPaused = false;
        if (!userPaused && !mediaFailed) {
          adVideo.muted = true;
          requestPlay();
        }
      }
    }

    gateEnter.addEventListener("click", onEnterClick);
    brassGate.addEventListener("click", onGateClick);
    gateIntroVideo.addEventListener("ended", beginReveal);
    gateIntroVideo.addEventListener("error", onGateError);
    adVideo.addEventListener("play", function () { fallback = false; mediaFailed = false; syncDock(); });
    adVideo.addEventListener("playing", function () { fallback = false; mediaFailed = false; syncDock(); });
    adVideo.addEventListener("pause", syncDock);
    adVideo.addEventListener("ended", syncDock);
    adVideo.addEventListener("error", onMediaError);

    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        if (!adVideo.paused && !adVideo.ended) {
          userPaused = true;
          adVideo.pause();
          syncDock();
        } else {
          startFromControl();
        }
      });
    }

    document.addEventListener("visibilitychange", onVisibility);

    window.addEventListener("wheel", rattle, { passive: true });
    window.addEventListener("touchmove", rattle, { passive: true });

    window.addEventListener("pagehide", saveState);
    window.addEventListener("pageshow", function (e) {
      if (!e.persisted) return;
      var st = window.__brassGate || {};
      if (st.opened && !opened) {
        opened = true;
        opening = false;
        revealing = false;
        window.clearTimeout(gateTimer);
        window.clearTimeout(revealTimer);
        document.removeEventListener("keydown", onKeydown, true);
        document.removeEventListener("focusin", onFocusIn);
        document.removeEventListener("scroll", pinTop, true);
        window.removeEventListener("load", onWindowLoad);
        window.removeEventListener("wheel", rattle);
        window.removeEventListener("touchmove", rattle);
        document.removeEventListener("visibilitychange", onVisibility);
        brassGate.classList.remove("is-running", "is-revealing", "is-rattled");
        try { gateIntroVideo.pause(); } catch (err) { /* gate is done */ }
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
