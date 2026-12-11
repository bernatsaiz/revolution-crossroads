// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-11), from PLAN.md "Spec: light mode, chosen by the reader",
// at the author's request. The light / dark mode: dark by default, a floating button to change it, and the choice kept
// in the browser for the next visit. No data.
//
// This file is loaded in the <head>, before the page is drawn, so a reader who chose light never sees the dark page first.
// When the mode changes it sends the event "themechange": the other scripts read their colours again and draw again.


// 1. The mode kept from the last visit (localStorage keeps a small text in the browser, for this site only)
function saved_theme() {
  let theme = "dark";
  try {
    if (localStorage.getItem("theme") === "light") {
      theme = "light";
    }
  } catch (error) {
    // some browsers do not allow localStorage (private mode): then the page is always dark at the start
  }
  return theme;
}

function set_theme(theme) {
  if (theme === "light") {
    document.documentElement.dataset.theme = "light";   // <html data-theme="light">: style.css changes its colours
  } else {
    delete document.documentElement.dataset.theme;
  }
}

set_theme(saved_theme());


// 2. The button, once the page is there: it changes the mode, keeps it, and tells the other scripts
document.addEventListener("DOMContentLoaded", function () {
  const button = document.getElementById("theme-button");

  function update_button() {
    if (document.documentElement.dataset.theme === "light") {
      button.setAttribute("aria-label", "Switch to dark mode");
      button.title = "Dark mode";
    } else {
      button.setAttribute("aria-label", "Switch to light mode");
      button.title = "Light mode";
    }
  }
  update_button();

  // 3. Change the mode: the colours, the choice kept, the button, and the other scripts told to draw again
  function change_theme(theme) {
    set_theme(theme);
    try {
      localStorage.setItem("theme", theme);
    } catch (error) {
      // nothing is kept: the page goes back to dark at the next visit
    }
    update_button();
    window.dispatchEvent(new Event("themechange"));
  }

  // 4. The change of mode, soft and gradual (AI, Claude Opus 5.5, 2026-12-11, 15:10, at the author's request: "que el canvi
  //    sigui suau i gradual i ja està"; PLAN.md "Spec: light mode", point 7). The browser's View Transitions take a picture
  //    of the page before the change and one after, and fade from one to the other (the timing is in style.css, section 10).
  //    Without View Transitions, or with reduced motion, it changes at once.
  let changing = false;   // true while the fade runs: a second click then is ignored
  button.addEventListener("click", function () {
    if (changing) {
      return;
    }
    let theme = "light";
    if (document.documentElement.dataset.theme === "light") {
      theme = "dark";
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition === undefined || reduce) {
      change_theme(theme);
      return;
    }
    changing = true;
    const transition = document.startViewTransition(function () {
      change_theme(theme);
    });
    transition.finished.then(function () {
      changing = false;
    });
  });
});
