/* ==========================================================================
   MAIN
   Optional enhancements only. Nothing here is required for the page to
   render, read or navigate correctly.
   ========================================================================== */

(function () {
  "use strict";

  // Marks that JS is available so CSS can safely opt into reveal animations.
  document.documentElement.classList.add("js");

  var prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  /* ------------------------------------------------------------------------
     1. Smooth anchor scrolling
     Native CSS smooth scrolling handles most of this; we intercept only to
     move keyboard focus to the target so the jump is announced properly.
     ------------------------------------------------------------------------ */

  document.addEventListener("click", function (event) {
    var link = event.target.closest('a[href^="#"]');
    if (!link) return;

    var id = link.getAttribute("href");
    if (!id || id === "#") return;

    var target = document.querySelector(id);
    if (!target) return;

    event.preventDefault();

    target.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start"
    });

    // Make the landing section focusable without adding it to the tab order.
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    target.focus({ preventScroll: true });

    if (history.pushState) {
      history.pushState(null, "", id);
    }
  });

  /* ------------------------------------------------------------------------
     2. Reveal on scroll
     Elements are only hidden once we know the observer can reveal them.
     ------------------------------------------------------------------------ */

  var revealTargets = document.querySelectorAll("[data-reveal]");

  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    revealTargets.forEach(function (el) {
      el.classList.add("reveal");
    });

    var revealer = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.08 }
    );

    revealTargets.forEach(function (el) {
      revealer.observe(el);
    });

    // Failsafe. `.reveal` sets opacity to 0, so if the observer never reports —
    // a stalled rendering lifecycle, an embedded webview, a headless browser —
    // the content would stay invisible forever. Reveal everything after a
    // grace period so a decoration can never cost the reader the page.
    window.setTimeout(function () {
      revealTargets.forEach(function (el) {
        el.classList.add("is-visible");
      });
    }, 3000);
  }

  /* ------------------------------------------------------------------------
     3. Tab lists inside mockups
     Implements the ARIA tabs pattern with roving tabindex and arrow keys.
     ------------------------------------------------------------------------ */

  document.querySelectorAll('[role="tablist"]').forEach(function (tablist) {
    var tabs = Array.prototype.slice.call(
      tablist.querySelectorAll('[role="tab"]')
    );
    if (!tabs.length) return;

    function select(tab) {
      tabs.forEach(function (item) {
        var selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;

        var panel = document.getElementById(
          item.getAttribute("aria-controls")
        );
        if (panel) panel.hidden = !selected;
      });
    }

    tablist.addEventListener("click", function (event) {
      var tab = event.target.closest('[role="tab"]');
      if (tab) select(tab);
    });

    tablist.addEventListener("keydown", function (event) {
      var index = tabs.indexOf(document.activeElement);
      if (index === -1) return;

      var next = null;
      switch (event.key) {
        case "ArrowRight":
        case "ArrowDown":
          next = tabs[(index + 1) % tabs.length];
          break;
        case "ArrowLeft":
        case "ArrowUp":
          next = tabs[(index - 1 + tabs.length) % tabs.length];
          break;
        case "Home":
          next = tabs[0];
          break;
        case "End":
          next = tabs[tabs.length - 1];
          break;
        default:
          return;
      }

      event.preventDefault();
      select(next);
      next.focus();
    });
  });

  /* ------------------------------------------------------------------------
     4. Section deck pager
     Tracks which section is on screen, keeps that chip centred in the rail,
     advances the progress rule, and lets the step buttons page through the
     document like a slide deck. Without JS every chip is still a plain
     working anchor link.
     ------------------------------------------------------------------------ */

  var deck = document.querySelector("[data-section-nav]");

  if (deck) {
    var track = deck.querySelector("[data-deck-track]");
    var prevBtn = deck.querySelector("[data-deck-prev]");
    var nextBtn = deck.querySelector("[data-deck-next]");

    var drawer = document.querySelector("[data-deck-drawer]");
    var countEl = document.querySelector("[data-deck-count]");

    // The strip defines the running order. Each stop collects every link that
    // points at it — the strip chip and the drawer link — so both stay in sync.
    var stops = Array.prototype.slice
      .call(deck.querySelectorAll('a[href^="#"]'))
      .map(function (chip) {
        var href = chip.getAttribute("href");
        var links = [chip];

        if (drawer) {
          Array.prototype.push.apply(
            links,
            Array.prototype.slice.call(drawer.querySelectorAll('a[href="' + href + '"]'))
          );
        }

        return { chip: chip, links: links, section: document.querySelector(href) };
      })
      .filter(function (stop) {
        return stop.section;
      });

    var activeIndex = -1;

    // Slide the rail so the active chip sits in the middle of the viewport.
    function centreChip(chip) {
      if (!track) return;

      var chipBox = chip.getBoundingClientRect();
      var trackBox = track.getBoundingClientRect();

      // Before first layout the track measures zero wide, which would yield a
      // bogus positive delta and scroll the first chip half out of view.
      if (!trackBox.width) return;

      var delta = chipBox.left - trackBox.left - (trackBox.width - chipBox.width) / 2;

      if (Math.abs(delta) < 2) return;

      if (prefersReducedMotion) {
        track.scrollLeft += delta;
      } else {
        track.scrollBy({ left: delta, behavior: "smooth" });
      }
    }

    // Keep the active link visible inside the drawer's own scroll area.
    // Adjusts scrollTop directly so the page itself never moves.
    function revealInDrawer(link) {
      if (!link) return;

      var panel = link.closest(".deck-drawer__panel");
      if (!panel || panel.scrollHeight <= panel.clientHeight) return;

      var linkBox = link.getBoundingClientRect();
      var panelBox = panel.getBoundingClientRect();

      if (linkBox.top < panelBox.top) {
        panel.scrollTop -= panelBox.top - linkBox.top + 8;
      } else if (linkBox.bottom > panelBox.bottom) {
        panel.scrollTop += linkBox.bottom - panelBox.bottom + 8;
      }
    }

    function setStepState(button, isDisabled) {
      if (!button) return;
      button.setAttribute("aria-disabled", String(isDisabled));
    }

    function setActive(index) {
      if (index === activeIndex || !stops[index]) return;
      activeIndex = index;

      stops.forEach(function (stop, i) {
        stop.links.forEach(function (link) {
          if (i === index) {
            link.setAttribute("aria-current", "true");
          } else {
            link.removeAttribute("aria-current");
          }
        });
      });

      // Runtime state, exposed as a custom property both the strip and the
      // drawer consume. Set on the root so either can read it.
      document.documentElement.style.setProperty(
        "--deck-progress",
        ((index + 1) / stops.length) * 100 + "%"
      );

      if (countEl) {
        countEl.textContent =
          ("0" + (index + 1)).slice(-2) + " / " + ("0" + stops.length).slice(-2);
      }

      centreChip(stops[index].chip);
      revealInDrawer(stops[index].links[1]);
      setStepState(prevBtn, index === 0);
      setStepState(nextBtn, index === stops.length - 1);
    }

    // Step buttons scroll the page but deliberately keep focus on the button,
    // so a keyboard user can press Next repeatedly.
    function step(direction) {
      var target = stops[activeIndex + direction];
      if (!target) return;

      target.section.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start"
      });
      setActive(activeIndex + direction);
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        step(-1);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        step(1);
      });
    }

    /* -- Drawer: toggle, Escape, and remembered state -------------------- */

    // The toggle lives in the site header, not inside the drawer
    var drawerToggle = document.querySelector("[data-deck-drawer-toggle]");

    if (drawer && drawerToggle) {
      var drawerLabel = drawerToggle.querySelector(".visually-hidden");
      var STORAGE_KEY = "padeuce:drawer";

      // localStorage throws in some privacy modes and under file://
      function remember(isOpen) {
        try {
          window.localStorage.setItem(STORAGE_KEY, isOpen ? "open" : "closed");
        } catch (error) {
          /* preference simply isn't persisted */
        }
      }

      function wasOpen() {
        try {
          return window.localStorage.getItem(STORAGE_KEY) === "open";
        } catch (error) {
          return false;
        }
      }

      function setDrawer(isOpen, persist) {
        drawer.classList.toggle("is-open", isOpen);
        drawerToggle.setAttribute("aria-expanded", String(isOpen));
        if (drawerLabel) {
          drawerLabel.textContent = isOpen ? "Hide section panel" : "Show section panel";
        }
        if (persist) remember(isOpen);
      }

      drawerToggle.addEventListener("click", function () {
        setDrawer(drawer.classList.contains("is-open") === false, true);
      });

      // Jumping to a section closes the drawer on narrow screens, where the
      // panel covers most of what you just navigated to.
      drawer.addEventListener("click", function (event) {
        if (event.target.closest("a") && window.innerWidth <= 768) {
          setDrawer(false, true);
        }
      });

      document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;
        if (!drawer.classList.contains("is-open")) return;
        setDrawer(false, true);
        drawerToggle.focus();
      });

      setDrawer(wasOpen(), false);
    }

    /* -- Scroll spy -------------------------------------------------------
       Computed from scroll position rather than an IntersectionObserver: the
       active section is simply the last one whose top has passed under the
       pinned bars. Deterministic, and it keeps working in environments where
       observer callbacks are unreliable. */

    var spyLastRun = 0;

    // The line just below the pinned header + strip. Read from
    // scroll-padding-top so it matches exactly where an anchor jump parks a
    // section — otherwise a jumped-to section lands just below the line and
    // the previous one stays highlighted.
    function stackLine() {
      var pad = parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingTop
      );

      if (!isNaN(pad)) return pad + 8;

      // scroll-padding-top: auto — fall back to measuring the pinned strip
      if (!deck) return 8;
      var offset = parseFloat(getComputedStyle(deck).top);
      return (isNaN(offset) ? 0 : offset) + deck.offsetHeight + 24;
    }

    function updateActiveFromScroll() {
      spyLastRun = Date.now();

      var line = stackLine();
      var index = 0;

      for (var i = 0; i < stops.length; i++) {
        if (stops[i].section.getBoundingClientRect().top <= line) {
          index = i;
        } else {
          break;
        }
      }

      setActive(index);
    }

    // Time-throttled rather than rAF-throttled on purpose: an rAF "ticking"
    // latch never clears if the rendering lifecycle stalls, which would kill
    // the spy for the rest of the session. The work here is a handful of
    // getBoundingClientRect calls, so a plain time gate is cheap enough.
    window.addEventListener(
      "scroll",
      function () {
        if (Date.now() - spyLastRun < 80) return;
        updateActiveFromScroll();
      },
      { passive: true }
    );

    // Catches the tail of a fling, where the last scroll event lands inside
    // the throttle window and would otherwise leave the wrong stop lit.
    window.addEventListener(
      "scrollend",
      updateActiveFromScroll,
      { passive: true }
    );

    window.addEventListener("resize", updateActiveFromScroll);

    // Re-centre once fonts and images have settled and chip widths are final
    window.addEventListener("load", function () {
      if (stops[activeIndex]) centreChip(stops[activeIndex].chip);
    });

    updateActiveFromScroll();
  }

  /* ------------------------------------------------------------------------
     5. Current year in the footer
     ------------------------------------------------------------------------ */

  var yearEl = document.querySelector("[data-year]");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
