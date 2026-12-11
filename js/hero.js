// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from ai/explorations/product/main.js (step 1), at the author's request.
// Rewritten with AI (Claude Opus 5.5, Claude Code, 2026-12-10), at the author's request (PLAN.md, hand-in spec, point 7):
// one square grey video, rendered once; this file frames it (always covering the hero, the phrase always whole on screen),
// colours it (original, inverted, or the two side colours) and plays it again on demand. All the choices are CSS variables
// at the top of the hero section of style.css. No data.


// 1. The elements
const hero = document.getElementById("hero");
const hero_frame = document.getElementById("hero-frame");
const hero_film = hero_frame.querySelector(".hero-film");
const hero_video = document.getElementById("hero-video");
const tint_multiply = document.getElementById("hero-tint-multiply");
const tint_screen = document.getElementById("hero-tint-screen");
const replay = document.getElementById("hero-replay");
const reduce_motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;


// 2. What the render says about the video (ai/explorations/03-word-shift/video/master/hero_master.json): the box of the phrase
//    on the square at its widest, with room for "these" and the comma (shares of the side), and when "United States" comes
const phrase_left = 0.2775;
const phrase_right = 0.6756;
const phrase_height = 0.0593;
const united_states_seconds = 4.2;


// 3. Which copy: the 1200 px one on small screens, the 2400 px one on the others
let copy = "large";
if (Math.max(window.innerWidth, window.innerHeight) < 1000) {
  copy = "small";
}


// 4. The framing. The square always covers the whole hero. The phrase goes to the side opposite the title
//    (author, 13:04: title top left -> phrase bottom right), or where --focus-x and --focus-y say if --focus-follow-title is 0.
//    The phrase is always kept whole on screen, at least --focus-margin from the edges.
const hero_title = hero.querySelector(".hero-title");

function read_variable(name) {
  return getComputedStyle(hero).getPropertyValue(name).trim();
}

function frame_video() {
  const width = hero.clientWidth;
  const height = hero.clientHeight;
  const zoom = Math.max(1, parseFloat(read_variable("--frame-zoom")) || 1);
  const margin = parseFloat(read_variable("--focus-margin")) || 0;

  // the side of the square on screen, and the size of the phrase box on it
  const side = Math.max(width, height) * zoom;
  const box_width = (phrase_right - phrase_left) * side;
  const box_height = phrase_height * side;

  // where the middle of the phrase should go, as shares of the hero
  let focus_x = parseFloat(read_variable("--focus-x")) / 100;
  let focus_y = parseFloat(read_variable("--focus-y")) / 100;
  if (read_variable("--focus-follow-title") === "1") {
    const hero_box = hero.getBoundingClientRect();
    // across: the lines of the title's text (not its block, which may be as wide as the screen); down: the whole title block
    const text = document.createRange();
    text.selectNodeContents(hero_title.querySelector("h1"));
    const lines_box = text.getBoundingClientRect();
    const title_box = hero_title.getBoundingClientRect();
    const title_x = (lines_box.left + lines_box.width / 2 - hero_box.left) / width;
    const title_y = (title_box.top + title_box.height / 2 - hero_box.top) / height;
    const push = parseFloat(read_variable("--focus-push"));
    focus_x = 0.5 + (0.5 - title_x) * push;
    focus_y = 0.5 + (0.5 - title_y) * push;
  }

  // keep the whole phrase on screen
  let middle_x = focus_x * width;
  let middle_y = focus_y * height;
  if (box_width + 2 * margin < width) {
    middle_x = Math.min(width - margin - box_width / 2, Math.max(margin + box_width / 2, middle_x));
  } else {
    middle_x = width / 2;
  }
  if (box_height + 2 * margin < height) {
    middle_y = Math.min(height - margin - box_height / 2, Math.max(margin + box_height / 2, middle_y));
  } else {
    middle_y = height / 2;
  }

  // where the top left corner of the square goes so the middle of the phrase lands there
  const box_middle = (phrase_left + phrase_right) / 2;
  let left = middle_x - box_middle * side;
  let top = middle_y - 0.5 * side;

  // never leave an edge of the video showing (this can move the phrase back towards the middle)
  left = Math.min(0, Math.max(width - side, left));
  top = Math.min(0, Math.max(height - side, top));

  hero_frame.style.left = left + "px";
  hero_frame.style.top = top + "px";
  hero_frame.style.width = side + "px";
  hero_frame.style.height = side + "px";

  // the real place of the phrase, for the dimming around it
  hero.style.setProperty("--phrase-x", (left + box_middle * side) + "px");
  hero.style.setProperty("--phrase-y", (top + 0.5 * side) + "px");

  // a warning while adjusting: the phrase does not fit on this screen
  if (box_width > width || box_height > height) {
    console.warn("hero: the phrase is wider than the screen with --frame-zoom " + zoom);
  }
}


// 5. The colour: a two-colour map, dark + grey x (light - dark).
//    The screen layer gives the dark colour, the multiply layer the step from dark to light.
function read_colour(value) {
  // let the browser turn any CSS colour into rgb(...)
  const probe = document.createElement("span");
  probe.style.color = value;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const numbers = getComputedStyle(probe).color.match(/[\d.]+/g);
  probe.remove();
  return [Number(numbers[0]), Number(numbers[1]), Number(numbers[2])];
}

function mix(a, b, amount) {
  const result = [];
  for (let i = 0; i < 3; i++) {
    result.push(a[i] + (b[i] - a[i]) * amount);
  }
  return result;
}

function as_css(colour) {
  return "rgb(" + Math.round(colour[0]) + ", " + Math.round(colour[1]) + ", " + Math.round(colour[2]) + ")";
}

let side_now = "";

function colour_video(side) {
  side_now = side;
  const tint = read_variable("--tint");
  let dark;
  let light;

  if (tint === "original") {
    hero_film.classList.remove("inverted");
    dark = read_colour(read_variable("--original-ink"));
    light = read_colour(read_variable("--original-paper"));
  } else if (tint === "sides-on-paper") {
    // the light mode (AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode"): not inverted, the paper of the page,
    // and the ink of the newspaper tinted with the side colour
    hero_film.classList.remove("inverted");
    light = read_colour("var(--paper)");
    dark = read_colour("var(--ink)");
    const strength = parseFloat(read_variable("--tint-strength"));
    dark = mix(dark, read_colour("var(--" + side + ")"), strength);
  } else {
    hero_film.classList.add("inverted");
    dark = read_colour("var(--paper)");
    light = read_colour("var(--ink)");
    if (tint === "sides") {
      const strength = parseFloat(read_variable("--tint-strength"));
      light = mix(light, read_colour("var(--" + side + ")"), strength);
    }
  }

  // multiply colour: (light - dark) / (255 - dark), per channel
  const step = [];
  for (let i = 0; i < 3; i++) {
    step.push(Math.max(0, light[i] - dark[i]) / (255 - dark[i]) * 255);
  }
  tint_screen.style.backgroundColor = as_css(dark);
  tint_multiply.style.backgroundColor = as_css(step);
}


// when the reader changes the light / dark mode, colour the video again with the same side
// (AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode"; js/theme.js sends the event)
window.addEventListener("themechange", function () {
  if (side_now !== "") {
    colour_video(side_now);
  }
});


// 6. The side follows the video: British ("old") until the first United States page, American ("new") after
// (the time of the frame on screen when the browser gives it, so the colour changes on the cut itself, half a frame early
//  because the new colour shows at the next paint)
function follow_time(time) {
  let side = "old";
  if (time >= united_states_seconds - 0.017) {
    side = "new";
  }
  if (side !== side_now) {
    colour_video(side);
  }
}

function watch_frames(now, frame) {
  follow_time(frame.mediaTime);
  if (!hero_video.paused && !hero_video.ended) {
    hero_video.requestVideoFrameCallback(watch_frames);
  }
}


// 7. Start (changed with AI, Claude Opus 5.5, Claude Code, 2026-12-10, 16:06, at the author's request: cover K09, from
//    ai/explorations/07-hero-type/cover.js; PLAN.md point 10).
//    - the first page fades in from black and stays still (the breath);
//    - the pages start when the reader moves the mouse (or touches, scrolls or presses a key), never before the breath is over;
//    - while the video plays it zooms out, from --zoom-start to --zoom-end, following the time of the video;
//    - when it ends, a short pause on "these United States", then the text comes in ("open" on the hero, style.css).
const breath = 1200;           // milliseconds
let breath_over = false;
let asked = false;             // the reader has moved the mouse, touched, scrolled or pressed a key
let started = false;

// the zoom for the moment of the video (0 at the start, 1 at the end), slow at both ends
function set_zoom() {
  let share = 0;
  if (hero_video.duration > 0) {
    share = hero_video.currentTime / hero_video.duration;
  }
  if (hero_video.ended || reduce_motion) {
    share = 1;
  }
  const zoom_start = parseFloat(read_variable("--zoom-start"));
  const zoom_end = parseFloat(read_variable("--zoom-end"));
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * share);
  hero.style.setProperty("--frame-zoom", zoom_start + (zoom_end - zoom_start) * eased);
}

// on every frame while the video plays: the zoom of this moment, and the video framed again
function follow_zoom() {
  set_zoom();
  frame_video();
  if (!hero_video.paused && !hero_video.ended) {
    requestAnimationFrame(follow_zoom);
  }
}

function open_hero() {
  hero.classList.add("open");
}

function start_video() {
  if (started || !breath_over || !asked) {
    return;
  }
  started = true;
  hero_video.play().catch(function () {
    // if the browser does not let the video play, the button can start it, and the text comes in
    replay.hidden = false;
    open_hero();
  });
  // if the video never ends (it cannot load), the text still comes in
  setTimeout(open_hero, 9000);
}

set_zoom();
frame_video();

if (reduce_motion) {
  // only the last frame, and the text at once
  hero_video.poster = hero_video.dataset[copy + "End"];
  hero.classList.add("still");
  colour_video("new");
  open_hero();
} else {
  hero_video.poster = hero_video.dataset[copy + "Start"];
  hero_video.src = hero_video.dataset[copy];
  colour_video("old");

  hero_video.addEventListener("play", function () {
    requestAnimationFrame(follow_zoom);
    if ("requestVideoFrameCallback" in hero_video) {
      hero_video.requestVideoFrameCallback(watch_frames);
    }
  });
  // for browsers without requestVideoFrameCallback (less exact: a few times per second)
  if (!("requestVideoFrameCallback" in hero_video)) {
    hero_video.addEventListener("timeupdate", function () {
      follow_time(hero_video.currentTime);
    });
  }

  // when it ends it stays on its last frame (the last zoom), the replay button appears, and after a pause the text
  hero_video.addEventListener("ended", function () {
    follow_zoom();
    hero.classList.add("ended");
    replay.hidden = false;
    setTimeout(open_hero, 700);
  });

  // playing it again: the text goes, and the video starts close again
  replay.addEventListener("click", function () {
    replay.hidden = true;
    hero.classList.remove("ended");
    hero.classList.remove("open");
    hero_video.currentTime = 0;
    colour_video("old");
    set_zoom();
    hero_video.play();
  });

  // the breath, then the first move of the reader
  setTimeout(function () {
    breath_over = true;
    start_video();
  }, breath);
  const kinds = ["pointermove", "touchstart", "wheel", "scroll", "keydown"];
  for (const kind of kinds) {
    window.addEventListener(kind, function () {
      asked = true;
      start_video();
    }, { once: true, passive: true });
  }
}


// 8. Frame again when the fonts arrive, and when the screen changes size (once per frame at most)
document.fonts.ready.then(frame_video);

let waiting = false;
window.addEventListener("resize", function () {
  if (waiting) {
    return;
  }
  waiting = true;
  requestAnimationFrame(function () {
    waiting = false;
    set_zoom();          // the zoom variables change with the shape of the screen (K09, AI 2026-12-10)
    frame_video();
  });
});


// 9. Leaving the hero (AI, Claude Opus 5.5, Claude Code, 2026-12-10, 14:24, at the author's request: "la transició amb el hero
//    ha de ser més orgànica"; PLAN.md point 9). How far the hero has scrolled out of the screen, from 0 to 1, as the CSS variable
//    --leave: style.css uses it to let the video sink and dissolve from below, and the title fade, while the first card comes up.
let leave_waiting = false;
function update_leave() {
  leave_waiting = false;
  const box = hero.getBoundingClientRect();
  let leave = -box.top / box.height;
  if (leave < 0) {
    leave = 0;
  }
  if (leave > 1) {
    leave = 1;
  }
  hero.style.setProperty("--leave", leave.toFixed(3));
}
window.addEventListener("scroll", function () {
  if (leave_waiting) {
    return;
  }
  leave_waiting = true;
  requestAnimationFrame(update_leave);
}, { passive: true });
update_leave();


// 10. The menu on phones (AI, Claude Opus 5.5, Claude Code, 2026-12-11, 13:10, at the author's request; PLAN.md "Spec: the
//     menu of the hero, and a responsive audit"). The "Menu" button of the hero opens the panel of the sections; a section,
//     the close button or Escape closes it. aria-expanded tells screen readers whether the panel is open.
const menu_button = document.getElementById("menu-button");
const menu_panel = document.getElementById("menu-panel");
const menu_close = document.getElementById("menu-close");

function open_menu() {
  menu_panel.hidden = false;
  menu_button.setAttribute("aria-expanded", "true");
  menu_close.focus();
}

function close_menu() {
  menu_panel.hidden = true;
  menu_button.setAttribute("aria-expanded", "false");
}

menu_button.addEventListener("click", open_menu);
menu_close.addEventListener("click", function () {
  close_menu();
  menu_button.focus();
});
// a click on a section closes the panel; the browser then goes to the section as usual
for (const link of menu_panel.querySelectorAll("a")) {
  link.addEventListener("click", close_menu);
}
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && !menu_panel.hidden) {
    close_menu();
    menu_button.focus();
  }
});
