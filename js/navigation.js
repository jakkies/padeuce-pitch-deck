/* ==========================================================================
   NAVIGATION
   The header carries only the logo and the section-drawer toggle, so all this
   file does is tighten the header's appearance once the page leaves the hero.
   The drawer itself is wired up in main.js.
   ========================================================================== */

(function () {
  "use strict";

  var header = document.querySelector("[data-header]");
  if (!header) return;

  var lastRun = 0;

  function updateHeaderState() {
    lastRun = Date.now();
    header.classList.toggle("is-stuck", window.scrollY > 40);
  }

  // Time-throttled rather than rAF-throttled: an rAF latch never clears if the
  // rendering lifecycle stalls, which would freeze the header's appearance.
  window.addEventListener(
    "scroll",
    function () {
      if (Date.now() - lastRun < 80) return;
      updateHeaderState();
    },
    { passive: true }
  );

  updateHeaderState();
})();
