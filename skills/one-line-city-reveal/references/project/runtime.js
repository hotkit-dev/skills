/* Scene runtime shared by every single-shot video pack.
   - Makes the scene deterministic: every CSS animation is paused and driven by seek(ms).
   - Seeded random so particles land in the same place on every render.
   - Browser preview plays in real time; ?render=1 waits for the renderer to seek frame by frame.
   Do not edit per scene. Scenes call SceneRuntime.init({...}) once. */
(function () {
  "use strict";

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var params = new URLSearchParams(location.search);
  var rendering = params.get("render") === "1";

  var api = {
    random: mulberry32(20261109),
    init: function (opts) {
      var root = document.querySelector("[data-scene]");
      var durationMs = opts.durationSeconds * 1000;
      var onSeek = opts.onSeek || function () {};
      var anims = [];

      function collect() {
        anims = document.getAnimations();
        anims.forEach(function (a) { a.pause(); });
      }

      function apply(ms) {
        anims.forEach(function (a) { a.currentTime = ms; });
        onSeek(ms);
      }

      function seek(ms) {
        apply(Math.max(0, Math.min(ms, durationMs)));
        return new Promise(function (resolve) {
          requestAnimationFrame(function () { requestAnimationFrame(resolve); });
        });
      }

      function check() {
        var problems = [];
        var vw = root.clientWidth, vh = root.clientHeight;
        document.querySelectorAll("[data-slot]").forEach(function (el) {
          var name = el.getAttribute("data-slot");
          var r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return;
          if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
            problems.push({ slot: name, issue: "outside the frame", rect: [r.left, r.top, r.right, r.bottom].map(Math.round) });
          }
          var box = el.closest("[data-box]");
          if (box) {
            var b = box.getBoundingClientRect();
            if (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) {
              problems.push({ slot: name, issue: "spills out of its block (" + box.getAttribute("data-box") + ")" });
            }
          }
          if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== "inline") {
            problems.push({ slot: name, issue: "text wider than its box", need: el.scrollWidth, have: el.clientWidth });
          }
          // Line height is in layout pixels, so compare it with the layout height (offsetHeight ignores
          // ancestor transforms such as a camera zoom); SVG text has no offsetHeight and uses the screen box.
          var lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.2;
          var h = el.offsetHeight != null ? el.offsetHeight : r.height;
          if (el.hasAttribute("data-one-line") && h > lh * 1.6) {
            problems.push({ slot: name, issue: "wraps to more than one line" });
          }
        });
        var boxes = Array.prototype.map.call(document.querySelectorAll("[data-box]"), function (el) {
          return { name: el.getAttribute("data-box"), r: el.getBoundingClientRect() };
        }).filter(function (b) { return b.r.width > 0 && b.r.height > 0; });
        for (var i = 0; i < boxes.length; i++) {
          for (var j = i + 1; j < boxes.length; j++) {
            var a = boxes[i].r, b = boxes[j].r;
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) {
              problems.push({ slot: boxes[i].name + " / " + boxes[j].name, issue: "blocks overlap" });
            }
          }
        }
        return problems;
      }

      var ready = (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
        root.classList.add("go");
        void root.offsetWidth;
        collect();
        apply(0);
      });

      window.__scene = {
        durationSeconds: opts.durationSeconds,
        fps: opts.fps,
        width: opts.width,
        height: opts.height,
        ready: ready.then(function () { return true; }),
        seek: function (ms) { return ready.then(function () { return seek(ms); }); },
        check: check
      };

      if (!rendering) {
        var fit = function () {
          var s = Math.min(innerWidth / opts.width, innerHeight / opts.height);
          root.style.transformOrigin = "0 0";
          root.style.transform = "scale(" + s + ")";
        };
        fit();
        addEventListener("resize", fit);
        ready.then(function () {
          if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) {
            apply(opts.holdMs != null ? opts.holdMs : durationMs - 1);
            return;
          }
          var t0 = performance.now();
          (function tick(now) {
            apply((now - t0) % durationMs);
            requestAnimationFrame(tick);
          })(t0);
        });
      }
    }
  };

  window.SceneRuntime = api;
})();
