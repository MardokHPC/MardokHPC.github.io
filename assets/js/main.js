/* Q-PROTOKOL - The Brass Gate: copy buttons, proof gauge, gate gear. */
(function () {
  "use strict";

  var reduce = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

  /* Copy buttons --------------------------------------------------------- */
  var status = document.getElementById("copy-status");

  function announce(message) {
    if (!status) return;
    status.textContent = "";
    window.setTimeout(function () { status.textContent = message; }, 40);
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      if (fallbackCopy(text)) { resolve(); } else { reject(new Error("copy failed")); }
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (btn) {
    var state = btn.querySelector(".copy-state");
    var cmd = btn.closest(".cmd");
    var idleLabel = btn.getAttribute("data-idle-label") || "Copy command";
    var doneLabel = btn.getAttribute("data-done-label") || "Copied";
    var failLabel = btn.getAttribute("data-fail-label") || "Copy failed";
    var timer = 0;

    function setState(text, kind) {
      if (state) state.textContent = text;
      btn.classList.toggle("is-copied", kind === "done");
      btn.classList.toggle("is-error", kind === "error");
      if (cmd) cmd.classList.toggle("is-copied", kind === "done");
      btn.setAttribute("aria-label", kind === "done" ? doneLabel : kind === "error" ? failLabel : idleLabel);
    }

    btn.addEventListener("click", function () {
      var selector = btn.getAttribute("data-copy-target");
      var target = selector ? document.querySelector(selector) : cmd ? cmd.querySelector("pre code") : null;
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

  /* Proof gauge ---------------------------------------------------------- */
  var gauge = document.getElementById("proofGauge");
  var needle = document.getElementById("proofNeedle");
  var gateSection = document.getElementById("commit-gate");

  if (gauge && needle) {
    var GATE_ANGLE = 104;
    var LOW_ANGLE = -112;
    var SWING = 160;
    var latched = false;
    var frame = 0;

    var prefersStill = function () { return !!(reduce && reduce.matches); };
    var applyGauge = function (angle, inGate) {
      needle.style.transform = "rotate(" + angle.toFixed(1) + "deg)";
      gauge.classList.toggle("is-gate", inGate);
    };

    var updateGauge = function () {
      frame = 0;
      if (prefersStill()) { applyGauge(GATE_ANGLE, true); return; }
      if (!latched && gateSection) {
        var rect = gateSection.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.62) latched = true;
      }
      if (latched) { applyGauge(GATE_ANGLE, true); return; }
      var doc = document.documentElement;
      var max = Math.max(1, doc.scrollHeight - window.innerHeight);
      var progress = Math.min(1, Math.max(0, (window.scrollY || doc.scrollTop || 0) / max));
      applyGauge(LOW_ANGLE + progress * SWING, false);
    };

    var requestGauge = function () {
      if (!frame) frame = window.requestAnimationFrame(updateGauge);
    };

    window.addEventListener("scroll", requestGauge, { passive: true });
    window.addEventListener("resize", requestGauge);
    updateGauge();
    if (reduce) {
      if (reduce.addEventListener) reduce.addEventListener("change", requestGauge);
      else if (reduce.addListener) reduce.addListener(requestGauge);
    }
  }

  /* Gate gear ------------------------------------------------------------ */
  var readout = document.querySelector(".gate-readout");
  if (readout) {
    if (!("IntersectionObserver" in window) || prefersStill()) {
      readout.classList.add("is-live");
    } else {
      var observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            readout.classList.add("is-live");
            observer.disconnect();
            break;
          }
        }
      }, { threshold: 0.4 });
      observer.observe(readout);
    }
  }
})();
