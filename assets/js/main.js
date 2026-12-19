/* Q-PROTOKOL - The Brass Gate: copy, proof gauge, videos, gate gear. */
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

  /* Proof gauge: rises with scroll, latches at the commit gate, then stops listening. */
  var gauge = document.getElementById("proofGauge");
  var needle = document.getElementById("proofNeedle");
  var note = document.getElementById("gaugeNote");
  var gate = document.getElementById("commit-gate");

  if (gauge && needle) {
    var GATE = 104;
    var LOW = -112;
    var SWING = 160;
    var locked = false;
    var raf = 0;

    var show = function (angle, on) {
      needle.style.transform = "rotate(" + angle.toFixed(1) + "deg)";
      gauge.classList.toggle("is-gate", on);
    };

    var request = function () {
      if (!locked && !raf) raf = window.requestAnimationFrame(update);
    };

    var update = function () {
      raf = 0;
      if (locked) return;
      if (still() || (gate && gate.getBoundingClientRect().top <= window.innerHeight * 0.62)) {
        locked = true;
        show(GATE, true);
        if (note) note.textContent = "gate locked";
        window.removeEventListener("scroll", request);
        window.removeEventListener("resize", request);
        if (reduce && reduce.removeEventListener) reduce.removeEventListener("change", request);
        return;
      }
      var doc = document.documentElement;
      var max = Math.max(1, doc.scrollHeight - window.innerHeight);
      var p = Math.min(1, Math.max(0, (window.scrollY || doc.scrollTop || 0) / max));
      show(LOW + p * SWING, false);
    };

    if (still()) {
      locked = true;
      show(GATE, true);
      if (note) note.textContent = "gate locked";
    } else {
      window.addEventListener("scroll", request, { passive: true });
      window.addEventListener("resize", request);
      if (reduce && reduce.addEventListener) reduce.addEventListener("change", request);
      update();
    }
  }

  /* Videos: poster without JS; autoplay in view unless reduced motion; manual toggle. */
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
