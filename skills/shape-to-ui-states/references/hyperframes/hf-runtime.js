/* HyperFrames bridge for single-shot scenes.
   Same API as runtime.js (SceneRuntime.random, SceneRuntime.init), but the clock belongs to HyperFrames:
   - The scene starts in its animated state synchronously (no font wait, no autoplay loop).
   - One seekable instance is registered on window.__hfAnime; HyperFrames calls seek(ms) for every frame.
   - seek(ms) sets every CSS animation inside the scene to ms and runs the scene's own onSeek(ms).
   Do not edit per scene. */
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

  window.SceneRuntime = {
    random: mulberry32(20261109),
    init: function (opts) {
      var root = document.querySelector("[data-scene]");
      var durationMs = opts.durationSeconds * 1000;
      var onSeek = opts.onSeek || function () {};
      root.classList.add("go");
      void root.offsetWidth;

      function apply(ms) {
        ms = Math.max(0, Math.min(ms, durationMs));
        document.getAnimations().forEach(function (a) {
          var t = a.effect && a.effect.target;
          if (t && root.contains(t)) { a.pause(); a.currentTime = ms; }
        });
        onSeek(ms);
      }

      apply(0);
      window.__hfAnime = window.__hfAnime || [];
      window.__hfAnime.push({ seek: apply, pause: function () {}, play: function () {} });
    }
  };
})();
