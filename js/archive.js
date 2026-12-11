// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from ai/explorations/01-pages-unit-chart/main.js and
// ai/explorations/product/main.js (steps 2 and 3), at the author's request. Spec: PLAN.md, "Spec: the final version".
// Cleaned with AI (Claude Fable 5.2, Claude Code, 2026-12-10), at the author's request (PLAN.md, "Spec: code review and
// clean-up for the commit"): the square block layout and the colour per town, both no longer used, were removed, and the
// sections after them renumbered; what is drawn did not change.
// Made faster with AI the same day (Claude Fable 5.2, Claude Code; PLAN.md, "Spec: performance, the evident fixes"): the piles
// of the map are placed once and with less work, and the issues are neither placed nor drawn while nothing has changed or
// while the stage is far from the screen; what is drawn did not change.
// And in the evening (the same; PLAN.md, "Spec: performance, three more points"): the coastline is read already cut
// (site/data/land.json) and no longer cut here from the land of the whole world, and an order of the piles is dropped as
// soon as it cannot be the best one; what is drawn did not change.
//
// Every surviving issue of 1770-1783 (one number of a newspaper) is one small rectangle on a canvas. As the reader scrolls,
// the rectangles move between four layouts:
//   -1. a still grid of print dots, on which the issues light up one by one and become a cloud around the texts,
//       which push the issues aside like water (section 4)
//    0. the same cloud, in grey
//    1. the newspapers over time: one row per newspaper, by month
//    2. piles in the towns, on a map of the colonies
// The movement follows the scroll, forwards and backwards (section 10): only the slow float of the cloud moves on its own.
//
// Data (made by notebooks/06_site_data.ipynb): site/data/archive.json (issues, newspapers, towns), site/data/map.json
// (counties and borders of the map), site/data/images.json (the page images, loaded on the first click).
// The coastline under the map is site/data/land.json (the Americas, kept from world-atlas, Natural Earth, by notebook 06)
// and site/data/lakes.json (section 13).


// ---------------------------------------------------------------------------
// 1. Numbers we use everywhere (the data is loaded at the end, in section 13)
// ---------------------------------------------------------------------------

let data = null;        // archive.json
let map_data = null;    // map.json
let images_data = null; // images.json, loaded on the first click
let land = null;        // the modern coastline (world-atlas) and the lakes: { americas, rest, lakes }, drawn under the map

// (AI, Claude Opus 5.5, 2026-12-10, 15:02, PLAN.md point 12) South America, to cut it from the Americas: a box south of the
// Caribbean that ends at the border of Panama and Colombia (about 77.5° W). Its corners go clockwise, as d3 wants.
const south_of_panama = {
  type: "Polygon",
  coordinates: [[[-77.4, 13], [-25, 13], [-25, -60], [-95, -60], [-95, 5], [-78, 7], [-77.4, 13]]],
};
const south_america_opacity = 0.35;   // at the map; it goes down to 0 by the end of the archive
let issues = [];
let number_of_issues = 0;
const newspaper_by_lccn = {};

// Day 0 is 1 January 1770; the timeline has 14 years of months
const first_date = new Date("1770-01-01T00:00:00Z");
const last_day = 5112;
const number_of_months = 14 * 12;
const one_day = 24 * 60 * 60 * 1000;   // in milliseconds

function date_of_day(day) {
  return new Date(first_date.getTime() + day * one_day);
}

// Nice formats for dates ("4 July 1776") and numbers ("16,913")
const format_date = d3.utcFormat("%-d %B %Y");
const format_number = d3.format(",");

const archive_reduce_motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;


// ---------------------------------------------------------------------------
// 2. The canvas and the size of the screen
// ---------------------------------------------------------------------------

const stage = document.getElementById("stage");
const steps_box = document.getElementById("steps");
const canvas = document.getElementById("pages");
const context = canvas.getContext("2d");
const map_svg = d3.select("#map");
const labels_svg = d3.select("#labels");
const tooltip = document.getElementById("tooltip");

let screen_width = 0;
let screen_height = 0;

// The whole screen, with a margin
function whole_area() {
  return {
    left: 32,
    right: screen_width - 32,
    top: 48,
    bottom: screen_height - 24,
  };
}

// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-10), from PLAN.md "Spec: responsive audit and fixes", at the author's request.
// The rule: no content covers other content, whatever the shape of the screen. So the timeline and the map are drawn only in
// the space that their caption leaves free: beside it, above it or below it, whichever is biggest. (The cards of the cloud are
// in the middle and move the issues aside instead, section 4; 14:36, the author: the timeline and the map do not react to the text.)
let free_areas = {};

// The box of a caption when its step is in the middle of the screen (where the reader reads it)
function text_box_of(step) {
  const step_box = step.getBoundingClientRect();
  let box = null;
  for (const child of step.children) {
    const child_box = child.getBoundingClientRect();
    if (box === null) {
      box = { left: child_box.left, right: child_box.right, top: child_box.top, bottom: child_box.bottom };
    } else {
      box.left = Math.min(box.left, child_box.left);
      box.right = Math.max(box.right, child_box.right);
      box.top = Math.min(box.top, child_box.top);
      box.bottom = Math.max(box.bottom, child_box.bottom);
    }
  }
  if (box === null) {
    return null;
  }
  // a step taller than the screen is read with its middle in the middle of the screen
  const shift = step_box.top + (step_box.height - screen_height) / 2;
  return {
    left: box.left - step_box.left,
    right: box.right - step_box.left,
    top: box.top - shift,
    bottom: box.bottom - shift,
  };
}

// For each layout with a caption (timeline, map): the free space next to the caption of the first step that shows it
function find_free_areas() {
  free_areas = {};
  const whole = whole_area();
  for (const step of document.querySelectorAll("#steps .step.view")) {
    const layout = step.dataset.layout;
    if (free_areas[layout] !== undefined) {
      continue;
    }
    const text = text_box_of(step);
    if (text === null) {
      continue;
    }
    const choices = [
      { left: text.right + 32, right: whole.right, top: whole.top, bottom: whole.bottom },   // on the right of the text
      { left: whole.left, right: whole.right, top: whole.top, bottom: text.top - 24 },       // above it
      { left: whole.left, right: whole.right, top: text.bottom + 24, bottom: whole.bottom }, // below it
    ];
    let best = whole;
    let best_size = 0;
    for (const choice of choices) {
      const width = choice.right - choice.left;
      const height = choice.bottom - choice.top;
      if (width > 0 && height > 0 && width * height > best_size) {
        best = choice;
        best_size = width * height;
      }
    }
    free_areas[layout] = best;
  }
}

// The space where we draw one layout (the whole screen if it has no caption)
function drawing_area(layout) {
  const area = free_areas[layout];
  if (area === undefined) {
    return whole_area();
  }
  return { left: area.left, right: area.right, top: area.top, bottom: area.bottom };
}

// A canvas has as many pixels as the screen really has (two per point on a retina screen)
function size_canvas() {
  const box = stage.getBoundingClientRect();
  screen_width = box.width;
  screen_height = box.height;
  const pixel_ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = screen_width * pixel_ratio;
  canvas.height = screen_height * pixel_ratio;
  context.setTransform(pixel_ratio, 0, 0, pixel_ratio, 0, 0);
}

// a number kept between 0 and 1
function between_0_and_1(value) {
  return Math.max(0, Math.min(1, value));
}


// ---------------------------------------------------------------------------
// 3. The size of one issue (the same in every layout)
// ---------------------------------------------------------------------------

// An issue is a small rectangle shaped like a newspaper page: 1.4 times taller than wide, with a small gap around it
let issue_width = 2;
let issue_height = 2.8;
let gap = 0.6;
let columns_per_month = 1;   // how many little columns of issues fit in one month of the timeline

// Space on the left for the names of the newspapers, and the smallest height of a row (so the names don't overlap).
// Both become 0 when the screen is too low for the names (see find_issue_size).
let name_width = 290;
let smallest_row = 17;

// The height of one row of the timeline: as tall as its busiest month needs, and never less than smallest_row
function row_height(most_issues, columns, size, this_gap) {
  const rows_of_issues = Math.ceil(most_issues / columns);
  return Math.max(smallest_row, 4 + rows_of_issues * (size * 1.4 + this_gap));
}

// On a phone (narrower than 700 px) the timeline is vertical and the piles of the map stand in a column (PLAN.md, "Phones").
// AI-assisted (Claude Opus 5.5, 2026-12-10): measured on the free space of the timeline, not the whole screen.
function is_narrow() {
  const area = drawing_area("timeline");
  return area.right - area.left < 700;
}

// The vertical timeline of a phone: space on the left for the years, and the width of one newspaper's column
// and the height of one month
const years_width = 40;
function vertical_sizes() {
  const area = drawing_area("timeline");
  return {
    column_width: (area.right - area.left - years_width) / data.newspapers.length,
    month_height: (area.bottom - area.top) / number_of_months,
  };
}

// The biggest issue size with which the whole timeline fits on the screen.
// AI-assisted (Claude Opus 5.5, 2026-12-10): first with the names of the newspapers; if the issues would be smaller than 1 px
// (a low screen, such as a phone held sideways), without the names (the name is in the tooltip, as on phones).
function find_issue_size() {
  if (is_narrow()) {
    find_issue_size_vertical();
    return;
  }
  name_width = 290;
  smallest_row = 17;
  if (fit_timeline(1)) {
    return;
  }
  name_width = 0;
  smallest_row = 0;
  fit_timeline(0.4);
}

// Try sizes from big to small, keep the first with which the timeline fits; false if none down to `smallest_size` fits
function fit_timeline(smallest_size) {
  const area = drawing_area("timeline");
  const width = area.right - area.left - name_width;
  const height = area.bottom - area.top - 30;   // space for the years at the bottom
  const month_width = width / number_of_months;

  for (let size = 8; size >= smallest_size; size = size - 0.05) {
    const this_gap = Math.max(0.5, size * 0.3);
    const columns = Math.floor(month_width / (size + this_gap));
    if (columns < 1) {
      continue;
    }
    let timeline_height = 0;
    for (const most_issues of data.most_issues_in_a_month) {
      timeline_height = timeline_height + row_height(most_issues, columns, size, this_gap);
    }
    if (timeline_height <= height) {
      issue_width = size;
      issue_height = size * 1.4;
      gap = this_gap;
      columns_per_month = columns;
      return true;
    }
  }
  return false;
}

// On a phone: the biggest size with which the busiest month of every newspaper fits in its column and in the height of one month
function find_issue_size_vertical() {
  const sizes = vertical_sizes();
  for (let size = 8; size > 0.3; size = size - 0.05) {
    const this_gap = Math.max(0.3, size * 0.3);
    const columns = Math.floor((sizes.column_width - 1) / (size + this_gap));
    if (columns < 1) {
      continue;
    }
    let fits = true;
    for (const most_issues of data.most_issues_in_a_month) {
      const rows = Math.ceil(most_issues / columns);
      if (rows * (size * 1.4 + this_gap) > sizes.month_height) {
        fits = false;
      }
    }
    if (fits) {
      issue_width = size;
      issue_height = size * 1.4;
      gap = this_gap;
      columns_per_month = columns;
      return;
    }
  }
}


// ---------------------------------------------------------------------------
// 4. Layout -1: the issues float around the texts, like water
// ---------------------------------------------------------------------------
// (Rewritten with AI, Claude Opus 5.5, Claude Code, 2026-12-10, at the author's request; PLAN.md, point 9.)
// Behind the first card there is only the still grid of print dots of the hero's texture (style.css, .stage::before).
// From the second card on, issues light up on that grid one by one, scattered evenly over the whole screen, in order of
// date; each first shines as a grid dot, then grows into its small page and starts to move, and the grid fades (14:40); the third card says what they are (one point per issue). Each text moves the points
// a little out of its way as it scrolls, as a hand moves through water, and they come back behind it. They hardly move
// on their own. (13:58, 14:29 and 14:36, the author: no issues behind the first card, faint at first, spread over the space
// and not drawn to the middle, moving aside discreetly, without a dark margin around the text, little movement.)

// A small random generator with a fixed start (the "seed"), so the issues are always in the same places
let seed = 11;
function random() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

// For each issue: a place on the screen, as a share of its width and height (from 0 to 1, evenly spread),
// a direction of its own (to drift in from, and to be pushed in if it is right in the middle of a text),
// and how fast it follows its place in the water
function make_cloud() {
  seed = 11;
  for (const issue of issues) {
    issue.cloud_across = random();
    issue.cloud_down = random();
    issue.cloud_angle = random() * 2 * Math.PI;
    issue.cloud_own = random();   // how far it keeps from a text, beyond the uneven edge (push_out)
    issue.cloud_speed = 0.012 + 0.02 * random();
    issue.text_fade = 1;
    issue.lit = 0;
    issue.alive = 1;
  }
}

// After a resize the place of each issue in the cloud is no longer known: it is forgotten here,
// and the issue goes straight to its new place the next time the cloud is worked out (see update_cloud)
function place_cloud() {
  for (const issue of issues) {
    issue.cloud_x = null;
    issue.cloud_y = null;
  }
}

// The cards whose texts push the issues, and the number of the second card among the steps (the issues start with it)
const cards = document.querySelectorAll("#steps .step.card");
let second_card_number = 0;
let cards_seen = 0;
for (const step of document.querySelectorAll("#steps .step")) {
  if (step.classList.contains("card")) {
    cards_seen = cards_seen + 1;
  }
  if (cards_seen === 2) {
    break;
  }
  second_card_number = second_card_number + 1;
}

// How strong the issues of the cloud are, from 0 to 1 (worked out in update_cloud, used for their colour in place_issues)
let cloud_strength = 1;

// The box of the text of every card that is on the screen now, with a margin around it, in the coordinates of the canvas
function text_boxes() {
  const stage_box = stage.getBoundingClientRect();
  const boxes = [];
  for (const card of cards) {
    let top = Infinity;
    let bottom = -Infinity;
    let left = Infinity;
    let right = -Infinity;
    for (const text of card.children) {
      const box = text.getBoundingClientRect();
      top = Math.min(top, box.top);
      bottom = Math.max(bottom, box.bottom);
      left = Math.min(left, box.left);
      right = Math.max(right, box.right);
    }
    // a card far above or below the screen pushes nothing
    if (bottom < stage_box.top - 200 || top > stage_box.bottom + 200) {
      continue;
    }
    boxes.push({
      x: (left + right) / 2 - stage_box.left,
      y: (top + bottom) / 2 - stage_box.top,
      half_width: (right - left) / 2 + 16,
      half_height: (bottom - top) / 2 + 16,
    });
  }
  return boxes;
}

// How far a point is from the middle of a text's box: 1 on the edge of the box, 2 twice as far, and so on.
// (It is measured as a rounded rectangle, with fourth powers instead of squares: x^4 + y^4 = 1 is a square with round corners.)
function reach_of(x, y, box) {
  const u = (x - box.x) / box.half_width;
  const v = (y - box.y) / box.half_height;
  return Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v));
}

// Push a point out of a text's way (rewritten with AI, Claude Opus 5.5, 2026-12-11, at the author's request: "no vull un
// gradient, simplement vull que els punts no s'apropin [...] molt suau [...] fins a on arriben i amb quina dispersió").
// The clear space is not the rectangle of the text (that reads as a block) but a rounded ellipse around it, a little rounder
// than the text is wide. Each issue stops at a distance of its own (`own`, from 0 to 1): from 1.45 times the ellipse, which
// already leaves the corners of the text clear, to about 2.3 times, with two slow waves around the text so the edge is
// uneven. Because every issue has its own distance, the cloud thins gradually towards the text by its spread alone: the
// issues keep their full colour. A point at distance r goes to the square root of r * r + edge * edge (the issues are not
// piled up at the edge), and the push is blended away towards 4, so the points farther than that do not move.
function soft_reach(x, y, box) {
  const half_height = Math.max(box.half_height, box.half_width * 0.4);
  const u = (x - box.x) / box.half_width;
  const v = (y - box.y) / half_height;
  return Math.sqrt(u * u + v * v);
}

function push_out(point, box, angle, own) {
  const reach = soft_reach(point.x, point.y, box);
  if (reach >= 4) {
    return;
  }
  const half_height = Math.max(box.half_height, box.half_width * 0.4);
  const direction = Math.atan2((point.y - box.y) / half_height, (point.x - box.x) / box.half_width);
  const edge = 1.45 + 0.8 * own * own + 0.08 * Math.sin(3 * direction + 1.3) + 0.06 * Math.sin(5 * direction + 0.4);
  const pushed = Math.sqrt(reach * reach + edge * edge);
  // how much of the push is kept: all of it near the text, none at 4 (slow at both ends)
  const kept = 1 - d3.easeCubicInOut(reach / 4);
  const new_reach = reach + (pushed - reach) * kept;
  if (reach < 0.01) {
    // right in the middle there is no direction to push in: use the issue's own angle
    point.x = box.x + Math.cos(angle) * box.half_width * new_reach;
    point.y = box.y + Math.sin(angle) * half_height * new_reach;
    return;
  }
  point.x = box.x + ((point.x - box.x) / reach) * new_reach;
  point.y = box.y + ((point.y - box.y) / reach) * new_reach;
}

// Work out where every issue of the cloud goes for this scroll position, and move it a little towards there
function update_cloud(position, boxes) {
  // 1. How many issues have joined: none behind the first card; they start joining when the first card has gone up,
  // and all of them have joined by the third card
  const joined = ramp(position, second_card_number + 0.6, 1.8);

  // 2. How strong they are: faint with the second card (a quarter), at most two thirds of their colour by the last card
  // (14:49, the author: "més subtils").
  // The still grid of dots fades as the issues join, and is gone when they all have (style.css, .stage::before)
  cloud_strength = 0.25 + 0.4 * ramp(position, second_card_number + 1.5, 2);
  stage.style.setProperty("--dots", (1 - joined).toFixed(3));

  // 3. The time of the slow currents (step 5). With reduced motion they stay still.
  let time = 0;
  if (!archive_reduce_motion) {
    time = float_time;
  }

  for (let i = 0; i < number_of_issues; i++) {
    const issue = issues[i];

    // 4. Joining the cloud: the issues join in order of date, wherever they are on the screen. In the first half of its
    // joining an issue lights up as a dot of the grid (lit); in the second half it grows into its page and starts to move (alive)
    issue.appear = between_0_and_1((joined - i / number_of_issues) / 0.12);
    issue.lit = between_0_and_1(issue.appear * 2);
    issue.alive = d3.easeSinInOut(between_0_and_1(issue.appear * 2 - 1));

    // 5. Its place on the screen: on a dot of the grid (the dots are 4 px apart, their middles at 2, 6, 10 ... px;
    // `place` is the top left corner of the issue, so half an issue is taken off)
    const grid_x = 4 * Math.round((16 + issue.cloud_across * (screen_width - 32) - 2) / 4) + 2;
    const grid_y = 4 * Math.round((16 + issue.cloud_down * (screen_height - 32) - 2) / 4) + 2;
    const place = {
      x: grid_x - issue_width / 2,
      y: grid_y - issue_height / 2,
    };

    // once alive, carried a little by slow currents: waves that depend on where the issue is, so issues near each other
    // drift together (up to about 3 px; 14:36, the author: "amb menys moviment"; 16:28, AI at the author's request: "encara més subtil")
    const current_x = Math.sin(place.y * 0.006 + time * 0.12) + 0.6 * Math.sin((place.x + place.y) * 0.004 - time * 0.08);
    const current_y = Math.sin(place.x * 0.005 - time * 0.1) + 0.6 * Math.cos((place.x - place.y) * 0.0045 + time * 0.09);
    place.x = place.x + (current_x / 1.6) * 3 * issue.alive;
    place.y = place.y + (current_y / 1.6) * 3 * issue.alive;

    // 6. The texts on the screen push it out of their way
    for (const box of boxes) {
      push_out(place, box, issue.cloud_angle, issue.cloud_own);
    }

    // 7. Like water: the issue moves only a small part of the way to its place on every frame, each at its own speed,
    // so the issues near a text flow aside slowly, one after another, and close in behind it
    if (issue.cloud_x === null || archive_reduce_motion) {
      issue.cloud_x = place.x;
      issue.cloud_y = place.y;
    } else {
      issue.cloud_x = issue.cloud_x + (place.x - issue.cloud_x) * issue.cloud_speed;
      issue.cloud_y = issue.cloud_y + (place.y - issue.cloud_y) * issue.cloud_speed;
    }

    // 8. An issue that is still on the letters (it follows its place slowly, so it can be late when a text arrives)
    // is hidden there, and only there (14:36, the author; 2026-12-11: no other fading near the texts, "no vull un gradient")
    issue.text_fade = 1;
    for (const box of boxes) {
      const reach = reach_of(issue.cloud_x, issue.cloud_y, box);
      const fade = between_0_and_1((reach - 0.85) / 0.2);
      issue.text_fade = Math.min(issue.text_fade, fade);
    }
  }
}


// (Layout 0 has no positions of its own: in the step "block" the issues stay where they are in the cloud and only
// turn grey, see place_issues in section 10.)


// ---------------------------------------------------------------------------
// 5. Layout 1: the newspapers over time
// ---------------------------------------------------------------------------

let month_scale = null;
let row_tops = [];

function make_timeline() {
  // the caption of the timeline says "Each column" when it is drawn upright and "Each row" when it is drawn across
  // (written with AI, Claude Opus 5.5, 2026-12-11, at the author's request; style.css hides the other word)
  document.documentElement.classList.toggle("timeline-upright", is_narrow());
  if (is_narrow()) {
    make_vertical_timeline();
    return;
  }
  const area = drawing_area("timeline");

  // a d3 scale turns the month number into an x position
  month_scale = d3.scaleLinear()
    .domain([0, number_of_months])
    .range([area.left + name_width, area.right]);

  // the top of each row, so that the whole timeline sits in the middle of the screen
  let total_height = 0;
  for (const most_issues of data.most_issues_in_a_month) {
    total_height = total_height + row_height(most_issues, columns_per_month, issue_width, gap);
  }
  row_tops = [];
  let y = area.top + Math.max(0, (area.bottom - area.top - 30 - total_height) / 2);
  for (const most_issues of data.most_issues_in_a_month) {
    row_tops.push(y);
    y = y + row_height(most_issues, columns_per_month, issue_width, gap);
  }
  row_tops.push(y);   // the bottom of the last row

  // every issue: its month gives the x, its place in the month gives a small column and row
  for (const issue of issues) {
    const row = newspaper_by_lccn[issue.lccn].timeline_row;
    const column_in_month = issue.place_in_month % columns_per_month;
    const row_in_month = Math.floor(issue.place_in_month / columns_per_month);
    issue.timeline_x = month_scale(issue.month) + column_in_month * (issue_width + gap);
    issue.timeline_y = row_tops[row] + 2 + row_in_month * (issue_height + gap);
  }
}

// On a phone: time runs down the screen, and each newspaper has a narrow column (in the order of the rows above)
function make_vertical_timeline() {
  const area = drawing_area("timeline");
  const sizes = vertical_sizes();

  // a d3 scale turns the month number into a y position
  month_scale = d3.scaleLinear()
    .domain([0, number_of_months])
    .range([area.top, area.bottom]);

  for (const issue of issues) {
    const column = newspaper_by_lccn[issue.lccn].timeline_row;
    const column_in_month = issue.place_in_month % columns_per_month;
    const row_in_month = Math.floor(issue.place_in_month / columns_per_month);
    issue.timeline_x = area.left + years_width + column * sizes.column_width + column_in_month * (issue_width + gap);
    issue.timeline_y = month_scale(issue.month) + row_in_month * (issue_height + gap);
  }
}


// ---------------------------------------------------------------------------
// 6. Layout 2: the map, with one pile of issues per town
// ---------------------------------------------------------------------------

// 6.1 Small geometry checks. A box is { left, top, width, height }; a line is { x1, y1, x2, y2 }.

// Do two boxes overlap? (with a margin around them)
function boxes_overlap(a, b, margin) {
  return a.left < b.left + b.width + margin &&
         b.left < a.left + a.width + margin &&
         a.top < b.top + b.height + margin &&
         b.top < a.top + a.height + margin;
}

// Does a line cross a box? We look at points every 2 pixels along the line, leaving out its two ends.
function line_crosses_box(line, box) {
  // A quick answer first: if the whole line is to one side of the box, 3 pixels away or more, no point of it is in the box
  // (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes"; the same in lines_too_close)
  if (Math.max(line.x1, line.x2) < box.left - 3 || Math.min(line.x1, line.x2) > box.left + box.width + 3 ||
      Math.max(line.y1, line.y2) < box.top - 3 || Math.min(line.y1, line.y2) > box.top + box.height + 3) {
    return false;
  }
  const length = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
  for (let d = 6; d < length - 2; d = d + 2) {
    const x = line.x1 + (line.x2 - line.x1) * d / length;
    const y = line.y1 + (line.y2 - line.y1) * d / length;
    if (x > box.left - 2 && x < box.left + box.width + 2 && y > box.top - 2 && y < box.top + box.height + 2) {
      return true;
    }
  }
  return false;
}

// On which side of the line from a to b is the point p? (-1, 0 or 1)
function side(ax, ay, bx, by, px, py) {
  return Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
}

// Do two lines cross? Each end of one line must be on a different side of the other line.
function lines_cross(a, b) {
  const ends_of_b_on_different_sides = side(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1) !== side(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const ends_of_a_on_different_sides = side(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1) !== side(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  return ends_of_b_on_different_sides && ends_of_a_on_different_sides;
}

// The distance from a point to the nearest point of a line
function distance_to_line(x, y, line) {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  let length_squared = dx * dx + dy * dy;
  if (length_squared === 0) {
    length_squared = 1;
  }
  // t says where the nearest point is along the line: 0 at its start, 1 at its end
  let t = ((x - line.x1) * dx + (y - line.y1) * dy) / length_squared;
  t = between_0_and_1(t);
  return Math.hypot(x - (line.x1 + t * dx), y - (line.y1 + t * dy));
}

// Are two lines running alongside each other? (some point of one line less than 4 pixels from the other)
function lines_too_close(a, b) {
  // A quick answer first: two lines that are 5 pixels apart or more, across or down, have no point less than 4 pixels from the other
  if (Math.min(a.x1, a.x2) > Math.max(b.x1, b.x2) + 5 || Math.max(a.x1, a.x2) < Math.min(b.x1, b.x2) - 5 ||
      Math.min(a.y1, a.y2) > Math.max(b.y1, b.y2) + 5 || Math.max(a.y1, a.y2) < Math.min(b.y1, b.y2) - 5) {
    return false;
  }
  const length = Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
  for (let d = 6; d < length - 2; d = d + 3) {
    const x = a.x1 + (a.x2 - a.x1) * d / length;
    const y = a.y1 + (a.y2 - a.y1) * d / length;
    if (distance_to_line(x, y, b) < 4) {
      return true;
    }
  }
  return false;
}

// The box of a town's ring (a small square around the town)
function ring_box(position) {
  return { left: position.x - 5, top: position.y - 5, width: 10, height: 10 };
}

// 6.2 The piles

let projection = null;
let piles = [];
let town_position = {};
let map_ready = false;   // the piles take about a second to place: we do it once, before the reader reaches the map

// The places to try around a town, from the best to the worst: nearer is better,
// and towards the west (inland) counts as farther than towards the east (the sea).
const offsets = [];
for (let distance = 0; distance < 500; distance = distance + 5) {
  let tries = 1;   // more tries on bigger circles
  if (distance > 0) {
    tries = Math.ceil(distance / 3);
  }
  for (let t = 0; t < tries; t++) {
    const angle = (t / tries) * 2 * Math.PI;
    const westward = Math.max(0, -Math.cos(angle));
    offsets.push({
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      cost: distance * (1 + westward),
    });
  }
}
offsets.sort((a, b) => a.cost - b.cost);

// The line from a town to the nearest point of its pile, or null if the pile covers its town
function line_to_pile(pile, left, top) {
  const inside_x = pile.town_x >= left - 2 && pile.town_x <= left + pile.width + 2;
  const inside_y = pile.town_y >= top - 2 && pile.town_y <= top + pile.height + 2;
  if (inside_x && inside_y) {
    return null;
  }
  return {
    x1: pile.town_x,
    y1: pile.town_y,
    x2: Math.max(left, Math.min(left + pile.width, pile.town_x)),
    y2: Math.max(top, Math.min(top + pile.height, pile.town_y)),
  };
}

// Three boxes of a pile at a given place: the issues alone, the issues with their name, and the name alone
function pile_box(pile, left, top) {
  return { left: left, top: top, width: pile.width, height: pile.height };
}
function pile_and_name_box(pile, left, top) {
  return { left: left, top: top, width: pile.box_width, height: pile.box_height };
}
function name_box(pile, left, top) {
  return { left: left + pile.width + 4, top: top, width: pile.box_width - pile.width - 4, height: pile.box_height };
}

// Is this place free for the pile? The answer has two parts: the pile alone, and the pile among the piles placed before it.
// (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes". It was one function, asked 900,000 times
// every time the piles were placed. The first part does not depend on the other piles, so place_piles works it out once
// for each pile and place, and remembers it. The checks are the same as before, and so are the places of the piles.)

// Part 1, the pile alone: the pile and its name must stay on the screen and cover no town ring;
// its line must cross no ring of another town, and not its own name. `area` is the space of the map.
function place_is_free_alone(pile, left, top, line, area) {
  // it must stay on the screen
  if (left < area.left || left + pile.box_width > area.right) {
    return false;
  }
  if (top < area.top + 20 || top + pile.box_height > area.bottom - 40) {
    return false;
  }

  const box_with_name = pile_and_name_box(pile, left, top);
  for (const town of data.towns) {
    let margin = 3;
    if (town.town === pile.town) {
      margin = 8;
    }
    if (boxes_overlap(box_with_name, ring_box(town_position[town.town]), margin)) {
      return false;
    }
  }

  if (line === null) {
    return true;
  }

  if (line_crosses_box(line, name_box(pile, left, top))) {
    return false;
  }
  for (const town of data.towns) {
    if (town.town !== pile.town && line_crosses_box(line, ring_box(town_position[town.town]))) {
      return false;
    }
  }
  return true;
}

// Part 2, the pile among the piles placed before it: the pile and its name must cover no other pile or name,
// and no line of another pile. Its own line must cross no other pile and no other line, and not run alongside one.
function place_is_free_among(pile, left, top, line, placed) {
  const box_with_name = pile_and_name_box(pile, left, top);
  const box = pile_box(pile, left, top);

  for (const other of placed) {
    if (boxes_overlap(box_with_name, pile_and_name_box(other, other.left, other.top), 6)) {
      return false;
    }
  }

  for (const other of placed) {
    if (other.line !== null && line_crosses_box(other.line, box)) {
      return false;
    }
  }

  if (line === null) {
    return true;
  }

  for (const other of placed) {
    if (other.line !== null && (lines_cross(line, other.line) || lines_too_close(line, other.line))) {
      return false;
    }
    if (line_crosses_box(line, pile_box(other, other.left, other.top))) {
      return false;
    }
  }
  return true;
}

// Place the piles one by one, in a given order: each takes the first free place around its town.
// Returns how much the piles had to move, in total (or Infinity if one found no place, or if the total reached `limit`).
function place_piles(order, area, limit) {
  const placed = [];
  let total_cost = 0;
  for (const pile of order) {
    let found = false;
    for (let k = 0; k < offsets.length; k++) {
      const offset = offsets[k];
      const left = pile.wanted_left + offset.x;
      const top = pile.wanted_top + offset.y;
      // part 1 of the answer is the same in every order: it is worked out the first time and kept in pile.free_alone
      if (pile.free_alone[k] === false) {
        continue;
      }
      const line = line_to_pile(pile, left, top);
      if (pile.free_alone[k] === undefined) {
        pile.free_alone[k] = place_is_free_alone(pile, left, top, line, area);
      }
      if (pile.free_alone[k] && place_is_free_among(pile, left, top, line, placed)) {
        pile.left = left;
        pile.top = top;
        pile.line = line;
        // moving a big pile counts more than moving a small one (the big ones should stay near their towns)
        total_cost = total_cost + offset.cost * Math.sqrt(pile.count);
        // a line over a name is allowed, but it counts as a move
        for (const other of placed) {
          if (line !== null && line_crosses_box(line, name_box(other, other.left, other.top))) {
            total_cost = total_cost + 400;
          }
          if (other.line !== null && line_crosses_box(other.line, name_box(pile, left, top))) {
            total_cost = total_cost + 400;
          }
        }
        found = true;
        break;
      }
    }
    if (!found) {
      return Infinity;
    }
    // The total only grows. Once it reaches `limit` (the best total of the orders tried before), this order cannot win
    // any more: it is dropped here, and the piles that are left are not placed.
    // (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, three more points": every order was placed to the end.)
    if (total_cost >= limit) {
      return Infinity;
    }
    placed.push(pile);
  }
  return total_cost;
}

// AI-assisted (Claude Opus 5.5, 2026-12-10): `in_column` says whether the piles go in the column on the right (section 6.3).
// It is true on a phone, and also on any screen where the piles do not all fit next to their towns (see ensure_map).
function make_map(in_column) {
  const area = drawing_area("map");

  // a d3 map projection turns longitude and latitude into x and y; fitExtent makes it fit the towns, with space around them
  const town_points = [];
  for (const town of data.towns) {
    town_points.push([town.lon, town.lat]);
  }
  // (AI, Claude Opus 5.5, 2026-12-10, 15:14, the author, PLAN.md point 12) the colonies large and in the middle of the screen:
  // two corners of the colonies, Georgia in the south-west and Maine in the north-east, so every colony is seen.
  // The rest of the continent goes on around them and fades out towards the edges of the screen (draw_map).
  town_points.push([-83.5, 31.0]);
  town_points.push([-67.0, 47.4]);
  // the map takes the whole screen, less a margin (6% of it), and not only the space left by the caption (15:02, the author);
  // the same space on both sides for the names of the piles, so the colonies are centred
  const whole = whole_area();
  const margin_x = screen_width * 0.06;
  const margin_y = screen_height * 0.06;
  let map_box = [[whole.left + margin_x + 100, whole.top + margin_y], [whole.right - margin_x - 100, whole.bottom - margin_y]];
  if (in_column) {
    map_box = [[whole.left + margin_x, whole.top + margin_y], [area.right - 190, whole.bottom - margin_y]];
  }
  // on a phone the towns fill the space left by the caption, and the piles stand on the right
  if (in_column && is_narrow()) {
    map_box = [[area.left + 8, area.top + 40], [area.right - 150, area.bottom - 40]];
  }
  projection = d3.geoConicConformal()
    .parallels([33, 45])
    .rotate([78, 0])
    .fitExtent(map_box, { type: "MultiPoint", coordinates: town_points });

  town_position = {};
  for (const town of data.towns) {
    const point = projection([town.lon, town.lat]);
    town_position[town.town] = { x: point[0], y: point[1] };
  }

  // the issues of each town, and the newspapers of each town in order of first issue (the order of the timeline)
  const issues_per_town = {};
  const newspapers_of_town = {};
  for (const newspaper of data.newspapers) {
    newspapers_of_town[newspaper.town] = [];
  }
  for (const newspaper of data.newspapers) {
    newspapers_of_town[newspaper.town].push(newspaper.lccn);
  }
  for (const issue of issues) {
    if (issues_per_town[issue.town] === undefined) {
      issues_per_town[issue.town] = 0;
    }
    issues_per_town[issue.town] = issues_per_town[issue.town] + 1;
  }

  // one pile per town: a block about as tall as it is wide, with its name on the right ("Boston 195", about 6.5 px per letter)
  piles = [];
  for (const town of data.towns) {
    const count = issues_per_town[town.town];
    if (count === undefined) {
      continue;
    }
    const columns = Math.ceil(Math.sqrt(count * (issue_height + gap) / (issue_width + gap)));
    const rows = Math.ceil(count / columns);
    const width = Math.min(count, columns) * (issue_width + gap);
    const height = rows * (issue_height + gap);
    const label_width = (town.town + " " + format_number(count)).length * 6.5 + 4;
    const position = town_position[town.town];
    piles.push({
      town: town.town,
      count: count,
      columns: columns,
      width: width,
      height: height,
      newspapers: newspapers_of_town[town.town],
      town_x: position.x,
      town_y: position.y,
      box_width: width + 6 + label_width,
      box_height: Math.max(height, 14),
      wanted_left: position.x - width / 2,   // where the pile would like to be: centred on its town
      wanted_top: position.y - height / 2,
      line: null,
      free_alone: [],   // for each place around its town (offsets): is it free, leaving the other piles aside? (place_piles)
    });
  }

  if (in_column) {
    place_piles_in_column();
  } else if (!place_piles_near_towns()) {
    return false;   // they do not all fit next to their towns: ensure_map tries again with the column
  }

  // every issue in the pile of its town: newspaper after newspaper, each in order of date.
  // Each newspaper gets a different lightness of the neutral colour, so the newspapers of one pile can be told apart.
  for (const pile of piles) {
    let n = 0;   // the place of the issue in the pile
    for (let newspaper_number = 0; newspaper_number < pile.newspapers.length; newspaper_number++) {
      const lccn = pile.newspapers[newspaper_number];
      const newspaper_rgb = d3.rgb(newspaper_colour(newspaper_number));   // once per newspaper, not once per issue
      for (const issue of issues) {
        if (issue.lccn !== lccn) {
          continue;
        }
        issue.map_x = pile.left + (n % pile.columns) * (issue_width + gap);
        issue.map_y = pile.top + Math.floor(n / pile.columns) * (issue_height + gap);
        issue.rgb = newspaper_rgb;
        n = n + 1;
      }
    }
  }
  return true;
}

// 6.3 On a phone: the piles one under the other in a column on the right, from north to south, each with a line to its town
function place_piles_in_column() {
  const area = drawing_area("map");
  const order = piles.slice();
  order.sort((a, b) => a.town_y - b.town_y);

  // the widest pile with its name decides where the column starts; the piles share the height of the screen
  let widest = 0;
  let total_height = 0;
  for (const pile of order) {
    widest = Math.max(widest, pile.box_width);
    total_height = total_height + pile.box_height;
  }
  const space = Math.max(4, (area.bottom - area.top - 40 - total_height) / (order.length - 1));
  let top = area.top + 20;
  for (const pile of order) {
    pile.left = area.right - widest;
    pile.top = top;
    pile.line = line_to_pile(pile, pile.left, pile.top);
    top = top + pile.box_height + space;
  }
}

// 6.4 On a wider screen: each pile next to its town, without covering the others.
// Returns false if no order lets every pile find a free place (AI-assisted, Claude Opus 5.5, 2026-12-10: they used to stay on their towns, on top of each other).
function place_piles_near_towns() {
  // Try 100 orders and keep the one where the piles move the least: the biggest pile first, then shuffled orders
  const area = drawing_area("map");   // the space of the map: the same for every try
  seed = 7;
  let best_order = null;
  let best_cost = Infinity;
  for (let attempt = 0; attempt < 100; attempt++) {
    const order = piles.slice();
    order.sort((a, b) => b.count - a.count);
    if (attempt > 0) {
      // shuffle: swap each pile with a random one before it
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        const kept = order[i];
        order[i] = order[j];
        order[j] = kept;
      }
    }
    const cost = place_piles(order, area, best_cost);   // dropped as soon as it is no better than the best so far
    if (cost < best_cost) {
      best_cost = cost;
      best_order = order;
    }
  }

  // place them again with the best order (to the end: no limit)
  if (best_order === null) {
    return false;
  }
  place_piles(best_order, area, Infinity);
  return true;
}

// Place the piles and draw the map, once (again after a resize)
function ensure_map() {
  if (map_ready) {
    return;
  }
  // next to their towns if they fit; if not (or on a phone), in the column on the right
  const placed = make_map(is_narrow());
  if (!placed) {
    make_map(true);
  }
  draw_map();
  map_ready = true;
  placed_layout = null;   // the issues have new places on the map: place_issues must work them out again (section 10.4)
}

// Place the piles when the browser has nothing else to do, so the page does not stop when the reader gets to the map.
// (requestIdleCallback is not in every browser: the others wait a second and a half.)
function place_map_when_idle() {
  if (window.requestIdleCallback !== undefined) {
    requestIdleCallback(ensure_map);
  } else {
    setTimeout(ensure_map, 1500);
  }
}


// ---------------------------------------------------------------------------
// 7. Colours
// ---------------------------------------------------------------------------

// One neutral colour for every colony, the light colour of the text: the map has no colours of its own,
// so it cannot be confused with the two side colours (--old, --new). The towns are told apart by their names and lines.
// (changed with AI, Claude Opus 5.5, 2026-12-10, at the author's request, PLAN.md point 8; was a muted colour per colony)
// (changed with AI, Claude Opus 5.5, 2026-12-10, PLAN.md point 8: every colour is a CSS variable of css/style.css)
// (changed with AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode": the colours are let, not const, and
// read_archive_colours, below, reads them again when the reader changes the light / dark mode)
let colony_colour = "";
let paper = "";          // the background of the page
let neutral = "";        // grey-beige, for the colonies without newspapers
let hover_colour = "";   // on the map, the issues of the newspaper under the mouse
let light_page = false;  // true in the light mode: the shades of the map go the other way (see shade)

// The colony of each town (the towns come with the abbreviation of their state)
const colony_of_abbreviation = {
  NH: "New Hampshire",
  MA: "Massachusetts",
  RI: "Rhode Island",
  CT: "Connecticut",
  NY: "New York",
  NJ: "New Jersey",
  PA: "Pennsylvania",
  VA: "Virginia",
  SC: "South Carolina",
};

// The colonies that have newspapers (filled in section 13)
const colonies_with_newspapers = {};

// A shade of a colour: the same colour with another lightness (0 black, 100 white), a little less saturated.
// The lightness values below are for the dark page; on the light page they are turned around (100 - lightness),
// so the shades stand out from the cream the same way they stand out from the black (AI, 2026-12-11, PLAN.md "Spec: light mode").
function shade(colour, lightness) {
  const hcl = d3.hcl(colour);
  hcl.l = lightness;
  if (light_page) {
    hcl.l = 100 - lightness;
  }
  hcl.c = hcl.c * 0.95;
  return hcl.formatHex();
}

// The light shade of the neutral colour: for the ring, the line and the name of every town
let town_colour = "";   // (read_archive_colours)

// The shades of the neutral colour for the newspapers of one town: the first newspaper light, the next darker, and so on
const newspaper_lightness = [74, 58, 68, 52, 71, 55, 64, 50, 61, 47];
function newspaper_colour(n) {
  return shade(colony_colour, newspaper_lightness[n % newspaper_lightness.length]);
}

// The colour of a colony on the map: only a tint over the dark page, so the map stays in the background.
// The names come from the Atlas ("Virginia Colony"); only the colonies with newspapers are coloured.
function colour_of(name) {
  const short_name = name.replace(" Colony", "");
  if (!colonies_with_newspapers[short_name]) {
    return d3.interpolateLab(paper, neutral)(0.1);
  }
  return d3.interpolateLab(paper, colony_colour)(0.16);   // a little lighter than the colonies without newspapers
}

// The colours of an issue on the canvas, as red, green, blue and opacity
let grey = null;           // the block and the timeline
let cloud_colour = null;   // the cloud: soft, so it stays in the background of the texts
let unseen = null;         // before an issue appears

// Read every colour of the archive from the CSS (at the start, and again when the light / dark mode changes)
function read_archive_colours() {
  colony_colour = ink_colour;
  paper = css_colour("--paper");
  neutral = css_colour("--map-empty");
  hover_colour = css_colour("--issue-hover");
  light_page = d3.hcl(paper).l > 50;   // a page lighter than the middle grey
  town_colour = shade(colony_colour, 76);
  const issue_rgb = d3.rgb(css_colour("--issue"));
  const cloud_rgb = d3.rgb(css_colour("--issue-cloud"));
  grey = { r: issue_rgb.r, g: issue_rgb.g, b: issue_rgb.b, a: 0.6 };
  cloud_colour = { r: cloud_rgb.r, g: cloud_rgb.g, b: cloud_rgb.b, a: 0.45 };
  unseen = { r: cloud_rgb.r, g: cloud_rgb.g, b: cloud_rgb.b, a: 0 };
}
read_archive_colours();

// Mix two colours: amount 0 gives the first, 1 the second
function mix_rgba(a, b, amount) {
  return {
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount,
    a: a.a + (b.a - a.a) * amount,
  };
}
function rgba_text(colour) {
  return "rgba(" + Math.round(colour.r) + "," + Math.round(colour.g) + "," + Math.round(colour.b) + "," + colour.a.toFixed(2) + ")";
}


// ---------------------------------------------------------------------------
// 8. Draw the map: coastline, colonies, borders, names
// ---------------------------------------------------------------------------

// Turn the rings of a county into an SVG path ("M x,y L x,y ... Z"); a county can have several rings (islands)
function county_to_path(county) {
  let path = "";
  for (const ring of county.rings) {
    for (let i = 0; i < ring.length; i++) {
      const point = projection(ring[i]);
      if (i === 0) {
        path = path + "M";
      } else {
        path = path + "L";
      }
      path = path + point[0].toFixed(1) + "," + point[1].toFixed(1);
    }
    path = path + "Z";
  }
  return path;
}

// The outlines of the counties of each colony on the screen: worked out once for each map, in colony_centres, and used
// by inside_colony. (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes": inside_colony used
// to work them out again for every place it tried, which took 0.4 s each time the map was drawn.)
let colony_shapes = {};

// The middle of each colony (the middle of its counties, the big ones counting more), for its name
function colony_centres() {
  const sums = {};
  colony_shapes = {};
  for (const county of map_data.counties) {
    const name = county.colony.replace(" Colony", "");
    if (sums[name] === undefined) {
      sums[name] = { x: 0, y: 0, area: 0 };
      colony_shapes[name] = [];
    }
    for (const ring of county.rings) {
      const points = [];
      for (const point of ring) {
        points.push(projection(point));
      }
      colony_shapes[name].push(points);
      const area = Math.abs(d3.polygonArea(points));
      const centre = d3.polygonCentroid(points);
      sums[name].x = sums[name].x + centre[0] * area;
      sums[name].y = sums[name].y + centre[1] * area;
      sums[name].area = sums[name].area + area;
    }
  }
  const names = [];
  for (const name in sums) {
    if (sums[name].area > 400) {   // leave out colonies too small to write their name
      names.push({ name: name, x: sums[name].x / sums[name].area, y: sums[name].y / sums[name].area });
    }
  }
  return names;
}

// Is the point (x, y) inside one of the counties of this colony?
function inside_colony(name, x, y) {
  for (const shape of colony_shapes[name]) {
    if (d3.polygonContains(shape, [x, y])) {
      return true;
    }
  }
  return false;
}

// Move the colony names so that the issues do not cover them: each name looks for the nearest free place
// to its centre that is still inside its colony. A name with no room is not written.
function move_names_away_from_piles(names) {
  const names_placed = [];
  const kept = [];
  for (const label of names) {
    const width = label.name.length * 6 + 4;   // about 6 pixels per letter
    const height = 13;
    let found = false;
    for (let distance = 0; distance < 160 && !found; distance = distance + 4) {
      let tries = 1;
      if (distance > 0) {
        tries = Math.ceil(distance / 2);
      }
      for (let t = 0; t < tries && !found; t++) {
        const angle = (t / tries) * 2 * Math.PI;
        const x = label.x + Math.cos(angle) * distance;   // the middle of the text
        const y = label.y + Math.sin(angle) * distance;   // the baseline of the text
        const box = { left: x - width / 2, top: y - 10, width: width, height: height };
        let free = true;
        for (const pile of piles) {
          // not on a pile or its name, and not on a town ring
          if (boxes_overlap(box, pile_and_name_box(pile, pile.left, pile.top), 3)) {
            free = false;
          }
          if (Math.abs(pile.town_x - x) < width / 2 + 6 && Math.abs(pile.town_y - (box.top + height / 2)) < height / 2 + 6) {
            free = false;
          }
        }
        for (const other of names_placed) {
          if (boxes_overlap(box, other, 0)) {
            free = false;
          }
        }
        if (free && !inside_colony(label.name, x, y - 4)) {
          free = false;
        }
        if (free) {
          names_placed.push(box);
          kept.push({ name: label.name, x: x, y: y });
          found = true;
        }
      }
    }
  }
  return kept;
}

function draw_map() {
  map_svg.selectAll("*").remove();
  const path = d3.geoPath(projection);

  // the modern coastline, a little lighter than the page, as a background.
  // Written with AI (Claude Opus 5.5, 2026-12-10, 15:02), at the author's request (PLAN.md point 12): the mainland of North
  // America in the colour of the land, the other land (islands) lighter, and South America lighter still; it fades out
  // as the reader goes on (place_issues). The Americas are one piece of land, so they are cut in two with two clip paths.
  if (land !== null) {
    const land_colour = css_colour("--map-land");
    // 0. (15:14, the author) the land fades out softly towards the edges of the screen: a mask with an elliptic gradient,
    // whole in the middle (where the colonies are) and nothing at the edges, so the map is never cut by the screen
    const defs = map_svg.append("defs");
    const gradient = defs.append("radialGradient").attr("id", "map-fade");   // in the box of the mask: an ellipse
    gradient.append("stop").attr("offset", 0.5).attr("stop-color", "white").attr("stop-opacity", 1);
    gradient.append("stop").attr("offset", 0.8).attr("stop-color", "white").attr("stop-opacity", 0.45);
    gradient.append("stop").attr("offset", 1).attr("stop-color", "white").attr("stop-opacity", 0);
    defs.append("mask").attr("id", "map-edges")
      .attr("maskUnits", "userSpaceOnUse").attr("x", 0).attr("y", 0).attr("width", screen_width).attr("height", screen_height)
      .append("rect").attr("width", screen_width).attr("height", screen_height).attr("fill", "url(#map-fade)");
    const land_layer = map_svg.append("g").attr("mask", "url(#map-edges)");
    // 1. the other land, at half
    land_layer.append("path").datum(land.rest).attr("d", path).attr("fill", land_colour).attr("opacity", 0.5);
    // 2. the two clip paths: inside South America, and everything but South America (the even-odd rule leaves a hole)
    const south_shape = path(south_of_panama) || "";
    defs.append("clipPath").attr("id", "map-south")
      .append("path").attr("d", south_shape);
    defs.append("clipPath").attr("id", "map-north")
      .append("path").attr("d", "M-99999,-99999H99999V99999H-99999Z" + south_shape).attr("clip-rule", "evenodd");
    // 3. the Americas twice: the north whole, the south lighter
    land_layer.append("path").datum(land.americas).attr("d", path).attr("fill", land_colour)
      .attr("clip-path", "url(#map-north)");
    land_layer.append("path").attr("class", "south-america").datum(land.americas).attr("d", path).attr("fill", land_colour)
      .attr("clip-path", "url(#map-south)").attr("opacity", south_america_opacity);
    // 4. the lakes, in the colour of the page
    land_layer.append("path").datum(land.lakes).attr("d", path).attr("fill", paper);
  }

  // the counties, coloured by their colony (their outline in the same colour, so we only see the colonies).
  // d3's data / join makes one path per county.
  map_svg.append("g")
    .selectAll("path")
    .data(map_data.counties)
    .join("path")
    .attr("d", (county) => county_to_path(county))
    .attr("fill-rule", "evenodd")
    .attr("fill", (county) => colour_of(county.colony))
    .attr("stroke", (county) => colour_of(county.colony))
    .attr("stroke-width", 1);

  // the borders between colonies (worked out in notebook 06, section 5), in the colour of the page
  map_svg.append("path")
    .datum({ type: "MultiLineString", coordinates: map_data.borders })
    .attr("d", path)
    .attr("fill", "none")
    .attr("stroke", paper)
    .attr("stroke-width", 1.3)
    .attr("stroke-linejoin", "round");

  // the name of each colony, moved away from the piles
  const names = move_names_away_from_piles(colony_centres());
  map_svg.append("g")
    .attr("class", "colony-names")
    .selectAll("text")
    .data(names)
    .join("text")
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("text-anchor", "middle")
    .text((d) => d.name);
}


// ---------------------------------------------------------------------------
// 9. Labels on top (newspaper names, years, towns), shown when the issues have arrived
// ---------------------------------------------------------------------------

// Three newspapers of the corpus are all called "The Virginia gazette" (Williamsburg), by different printers.
// Printers from the Library of Congress catalogue records (see ai/research/research-log.md, S61).
const printers = {
  sn84024739: "Purdie & Dixon, then Dixon & Hunter",
  sn84024741: "Rind, then Pinkney",
  sn84024742: "Purdie",
};

// The name of a newspaper as it is written on the screen: without "The", and with the printer for the three Williamsburg papers
function newspaper_label(newspaper) {
  let title = newspaper.title.replace(/^The /, "").replace(" ,", ",");
  if (printers[newspaper.lccn] !== undefined) {
    title = title + " (" + printers[newspaper.lccn] + ")";
  }
  return title;
}

// Layout 1 on a phone: the years on the left (every other year) and a line across the columns on July 1776
function draw_vertical_timeline_labels() {
  const area = drawing_area("timeline");
  for (let year = 1770; year <= 1784; year = year + 2) {
    labels_svg.append("text")
      .attr("x", area.left)
      .attr("y", month_scale((year - 1770) * 12) + 4)
      .text(year);
  }
  const july_1776 = month_scale(6 * 12 + 6);
  labels_svg.append("line")
    .attr("x1", area.left + years_width)
    .attr("x2", area.right)
    .attr("y1", july_1776)
    .attr("y2", july_1776)
    .attr("stroke", new_word_colour)   // July 1776 marks independence: the American colour (PLAN.md point 8, changed with AI, 2026-12-10)
    .attr("stroke-dasharray", "1 3")
    .attr("opacity", 0.6);
}

// Layout 1: the name of each newspaper on the left of its row, the years at the bottom, and a line on July 1776
function draw_timeline_labels() {
  if (is_narrow()) {
    draw_vertical_timeline_labels();
    return;
  }
  for (const newspaper of data.newspapers) {
    if (name_width === 0) {
      break;   // a low screen: no room for the names (AI-assisted, Claude Opus 5.5, 2026-12-10)
    }
    let title = newspaper_label(newspaper);
    if (title.length > 46) {
      title = title.slice(0, 45) + "…";
    }
    labels_svg.append("text")
      .attr("class", "newspaper-name")
      .attr("x", month_scale.range()[0] - 12)
      .attr("y", row_tops[newspaper.timeline_row] + 10)
      .attr("text-anchor", "end")
      .text(title);
  }

  // a d3 axis draws the ticks and the years of a scale
  const year_scale = d3.scaleUtc()
    .domain([first_date, date_of_day(last_day + 1)])
    .range(month_scale.range());
  labels_svg.append("g")
    .attr("class", "axis")
    .attr("transform", "translate(0," + (row_tops[row_tops.length - 1] + 6) + ")")
    .call(d3.axisBottom(year_scale).ticks(d3.utcYear.every(1)).tickFormat(d3.utcFormat("%Y")));

  const july_1776 = month_scale(6 * 12 + 6);
  labels_svg.append("line")
    .attr("x1", july_1776)
    .attr("x2", july_1776)
    .attr("y1", row_tops[0])
    .attr("y2", row_tops[row_tops.length - 1])
    .attr("stroke", new_word_colour)   // July 1776 marks independence: the American colour (PLAN.md point 8, changed with AI, 2026-12-10)
    .attr("stroke-dasharray", "1 3")
    .attr("opacity", 0.6);
}

// Layout 2: for each pile that left its town, a ring on the town and a short line to the pile;
// and for every pile, its town and number of issues on its right
function draw_pile_labels() {
  for (const pile of piles) {
    if (pile.line !== null) {
      labels_svg.append("line")
        .attr("x1", pile.line.x1)
        .attr("y1", pile.line.y1)
        .attr("x2", pile.line.x2)
        .attr("y2", pile.line.y2)
        .attr("stroke", town_colour)
        .attr("stroke-width", 0.7)
        .attr("opacity", 0.8);
      labels_svg.append("circle")
        .attr("cx", pile.town_x)
        .attr("cy", pile.town_y)
        .attr("r", 2.8)
        .attr("fill", paper)
        .attr("stroke", town_colour)
        .attr("stroke-width", 1.1);
    }
    const label = labels_svg.append("text")
      .attr("class", "town")
      .attr("x", pile.left + pile.width + 8)
      .attr("y", pile.top + 9)
      .style("fill", town_colour)
      .text(pile.town + " ");
    label.append("tspan")
      .attr("class", "count")
      .text(format_number(pile.count));
  }
}

let labels_view = null;   // the layout whose labels are drawn (null: none)

// (AI-assisted, Claude Opus 5.5, 2026-12-10, at the author's request: the labels fade in and out gradually, never at once.)
// Leaving a layout: the labels fade out first, and are removed only when they are invisible.
// Arriving at one: they are drawn invisible, then fade in (the times are in style.css, #labels).
let labels_timer = null;
function draw_labels(view) {
  labels_view = view;
  clearTimeout(labels_timer);
  labels_svg.classed("on", false);
  if (view !== 1 && view !== 2) {
    labels_timer = setTimeout(() => {
      if (labels_view === view) {
        labels_svg.selectAll("*").remove();
      }
    }, 700);
    return;
  }
  labels_timer = setTimeout(() => {
    if (labels_view !== view) {
      return;
    }
    labels_svg.selectAll("*").remove();
    if (view === 1) {
      draw_timeline_labels();
    }
    if (view === 2) {
      draw_pile_labels();
    }
    labels_svg.classed("on", true);
  }, 150);
}


// ---------------------------------------------------------------------------
// 10. The scroll: where the reader is, and where every issue is at that point
// ---------------------------------------------------------------------------

// 10.1 How far the steps have scrolled, in screens: step number k has its top in the middle of the screen when the value is k
function scroll_position() {
  const top = steps_box.getBoundingClientRect().top;
  return (window.innerHeight * 0.5 - top) / window.innerHeight;
}

// 10.2 What each step shows (data-layout in index.html), as a number:
// -1 the cloud, 0 the cloud in grey (the block), 1 the timeline, 2 the map
const layout_numbers = { cloud: -1, block: 0, timeline: 1, map: 2 };
const step_layouts = [];
for (const step of document.querySelectorAll("#steps .step")) {
  step_layouts.push(layout_numbers[step.dataset.layout]);
}

// 10.3 The layout for a scroll position, as one number, and in between while moving.
// Each change happens where one step gives way to the next, over `width` screens of scroll:
// the issues move from one layout to another over 0.8 of a screen.
function ramp(position, middle, width) {
  return between_0_and_1((position - (middle - width / 2)) / width);
}
function layout_at(position) {
  let layout = step_layouts[0];
  for (let k = 1; k < step_layouts.length; k++) {
    const change = step_layouts[k] - step_layouts[k - 1];
    if (change === 0) {
      continue;
    }
    let width = 0.8;
    let middle = k;
    // (AI, 2026-12-10, 14:31, PLAN.md point 9) the cloud goes to the timeline while the last grey card leaves and the
    // timeline card comes up; the map comes after the screen with the timeline alone, as the map card comes up
    if (step_layouts[k - 1] === 1 && step_layouts[k] === 2) {
      middle = k + 0.1;
    }
    layout = layout + change * ramp(position, middle, width);
  }
  if (archive_reduce_motion) {
    layout = Math.round(layout);   // reduced motion: the layouts change without moving
  }
  return layout;
}

// 10.4 The position and the colour of every issue for one scroll position
// (AI-assisted, Claude Opus 5.5, 2026-12-10, at the author's request: "que es comencin a moure des de la forma anterior".
// In the block step the issues stay in the cloud and only turn grey; from there they move straight
// to the timeline, so the shape they arrived in is the shape they leave from.)
function x_of(issue, layout) {
  if (layout <= 0) {
    return issue.cloud_x;   // where it is now in the cloud (section 4)
  }
  if (layout === 1) {
    return issue.timeline_x;
  }
  return issue.map_x;
}
function y_of(issue, layout) {
  if (layout <= 0) {
    return issue.cloud_y;
  }
  if (layout === 1) {
    return issue.timeline_y;
  }
  return issue.map_y;
}

let shown_layout = -1;
let float_time = 0;   // seconds since the page opened, for the slow float of the cloud
// So that nothing is worked out twice (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes"):
let placed_layout = null;    // the layout the issues are placed for now (null: they have to be placed again)
let issues_changed = true;   // did the last place_issues move any issue? If not, there is nothing to draw again

function place_issues(position) {
  const layout = layout_at(position);
  shown_layout = layout;
  if (layout > 1 && !map_ready) {
    ensure_map();   // the reader got to the map before the piles were placed
  }
  if (layout < 1) {
    // the cloud moves with the texts on the screen now, and on its own (section 4)
    update_cloud(position, text_boxes());
  }

  // In the timeline and on the map (layout 1 or more) the place and the colour of an issue depend only on `layout`:
  // if it is the same as the last time, every issue is already right. In the cloud the issues float, so they always change.
  issues_changed = layout < 1 || layout !== placed_layout;
  if (issues_changed) {
    place_every_issue(layout);
    placed_layout = layout;
  }

  // the map fades in on the way to it
  map_svg.style("opacity", between_0_and_1(layout - 1));
  // (AI, Claude Opus 5.5, 2026-12-10, 15:02, PLAN.md point 12) South America fades out from the map caption to the end of the archive
  const map_step = step_layouts.indexOf(2);
  const fading = between_0_and_1((position - (map_step + 0.5)) / (step_layouts.length - 0.5 - (map_step + 0.5)));
  map_svg.select(".south-america").attr("opacity", south_america_opacity * (1 - fading));

  // the labels and the mouse only when the issues are still at a layout (not moving)
  let still_at = null;
  if (Math.abs(layout - Math.round(layout)) < 0.001) {
    still_at = Math.round(layout);
  }
  if (still_at !== labels_view) {
    draw_labels(still_at);
    make_finder(still_at);
  }
}

// The place, the colour and the size of every issue for one layout (a number from -1 to 2, see layout_at)
function place_every_issue(layout) {
  // moving from layout `from` to the next one; `progress` goes from 0 to 1 (0 when it is not moving)
  let from = Math.floor(layout);
  if (from === 2) {
    from = 1;
  }
  const progress = layout - from;

  // the colour of the issue before, and its text for the canvas ("rgba(...)"): see where issue.fill is set, below
  let colour_before = null;
  let fill_before = "";

  for (let i = 0; i < number_of_issues; i++) {
    const issue = issues[i];

    // Each issue changes a little after the one before it, the earliest first, so the next layout fills in order of date.
    let delay = (i / number_of_issues) * 0.5;
    let stretch = 0.5;
    // from the cloud to the timeline (AI-assisted, Claude Opus 5.5, 2026-12-10, at the author's request: "més gradual i més divers"):
    // not in order of date, which made the first issues arrive while the others had not moved yet. Every issue leaves
    // at almost the same time, with a small delay and a speed of its own, so the whole cloud flows at once.
    if (from === 0) {
      delay = ((i * 0.618) % 1) * 0.25;
      stretch = 0.6 + ((i * 0.381) % 1) * 0.15;
      // every issue has arrived by the end of the way (2026-12-11, AI at the author's request: some were still moving when
      // the timeline was reached, and jumped)
      stretch = Math.min(stretch, 1 - delay);
    }
    let moved = d3.easeCubicInOut(between_0_and_1((progress - delay) / stretch));
    if (from === 0) {
      moved = d3.easeSinInOut(between_0_and_1((progress - delay) / stretch));   // a gentler start and end
    }
    issue.x = x_of(issue, from) + (x_of(issue, from + 1) - x_of(issue, from)) * moved;
    issue.y = y_of(issue, from) + (y_of(issue, from + 1) - y_of(issue, from)) * moved;

    // on the way from the cloud to the timeline each issue takes a slightly curved path, to one side or the other
    if (from === 0 && moved > 0 && moved < 1) {
      const bend = Math.sin(moved * Math.PI) * 60 * (((i * 0.7548) % 1) - 0.5);
      const dx = x_of(issue, 1) - x_of(issue, 0);
      const dy = y_of(issue, 1) - y_of(issue, 0);
      const length = Math.max(1, Math.hypot(dx, dy));
      issue.x = issue.x - (dy / length) * bend;
      issue.y = issue.y + (dx / length) * bend;
    }

    // in the cloud (and while it is grey, before the timeline): a slow float of a pixel or two, each issue at its own pace;
    // it fades out as the issues leave for the timeline
    let float_weight = 0;
    if (layout < 0) {
      float_weight = 1;
    } else if (layout < 1) {
      float_weight = 1 - layout;
    }
    float_weight = float_weight * issue.alive;   // a dot of the grid that has not come alive yet stays still
    if (float_weight > 0 && !archive_reduce_motion) {
      const phase = i * 2.399;   // the golden angle, so neighbours do not move together
      issue.x = issue.x + Math.sin(float_time * 0.25 + phase) * 0.7 * float_weight;   // smaller and slower since 14:36, again at 16:28
      issue.y = issue.y + Math.cos(float_time * 0.2 + phase * 1.3) * 0.7 * float_weight;
    }

    // the colour: soft in the cloud, grey in the block and the timeline, the colour of its newspaper on the map;
    // in the cloud, an issue that has not joined yet is invisible, lights up while it joins (section 4, step 4),
    // all of them are faint at first (cloud_strength), and they fade near a text (step 8)
    let colour = grey;
    if (from === -1) {
      colour = mix_rgba(cloud_colour, grey, moved);
    }
    if (from <= 0) {
      let strength = issue.lit * cloud_strength * issue.text_fade;
      if (from === 0) {
        strength = strength + (1 - strength) * moved;   // on the way to the timeline, back to the full colour
      }
      colour = mix_rgba(unseen, colour, strength);
    }
    if (from === 1 && moved > 0) {
      const own = { r: issue.rgb.r, g: issue.rgb.g, b: issue.rgb.b, a: 1 };
      colour = mix_rgba(grey, own, moved);
    }
    // most issues have exactly the colour of the one before: the text of a colour is written only when the colour changes
    // (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes": it was written for every issue)
    if (colour_before === null || colour.r !== colour_before.r || colour.g !== colour_before.g ||
        colour.b !== colour_before.b || colour.a !== colour_before.a) {
      colour_before = colour;
      fill_before = rgba_text(colour);
    }
    issue.fill = fill_before;
    issue.opacity = colour.a;   // 0 when the issue is not seen at all: draw_issues leaves it out

    // the size: in the cloud an issue grows from a dot of the grid (1.2 px) to its page while it comes alive
    let size = 1;
    if (from <= 0) {
      size = issue.alive;
    }
    // on the way to the timeline the issues that had not grown yet (the last to join the cloud, 1782-83) grow with the move,
    // instead of jumping to their size when the timeline is reached (2026-12-11, AI at the author's request: "es trenca de cop")
    if (from === 0) {
      size = issue.alive + (1 - issue.alive) * moved;
    }
    issue.draw_width = 1.2 + (issue_width - 1.2) * size;
    issue.draw_height = 1.2 + (issue_height - 1.2) * size;
  }
}


// ---------------------------------------------------------------------------
// 11. Draw the issues on the canvas
// ---------------------------------------------------------------------------

let issue_under_mouse = null;

function draw_issues() {
  context.clearRect(0, 0, screen_width, screen_height);
  // (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes": the two shortcuts of this loop)
  let colour_set = null;   // the colour the canvas is filling with now
  for (const issue of issues) {
    // an issue that is not seen at all (it has not joined the cloud yet, or it is under a text) would leave no mark
    if (issue.opacity === 0) {
      continue;
    }
    let colour = issue.fill;
    // on the map, the newspaper under the mouse is very light
    if (labels_view === 2 && issue_under_mouse !== null && issue.lccn === issue_under_mouse.lccn) {
      colour = hover_colour;
    }
    // most issues have the colour of the one before: the canvas is told the colour only when it changes
    if (colour !== colour_set) {
      context.fillStyle = colour;
      colour_set = colour;
    }
    // drawn around the middle of its place, so a small dot of the grid sits where the page will be
    const left = issue.x + (issue_width - issue.draw_width) / 2;
    const top = issue.y + (issue_height - issue.draw_height) / 2;
    context.fillRect(left, top, issue.draw_width, issue.draw_height);
  }

  // a frame around the issue under the mouse
  if (issue_under_mouse !== null) {
    context.strokeStyle = ink_colour;   // not a side: the colour of the text (PLAN.md point 8, changed with AI, 2026-12-10)
    context.lineWidth = 1;
    context.strokeRect(issue_under_mouse.x - 2, issue_under_mouse.y - 2, issue_width + 4, issue_height + 4);
  }
}

// 11.1 Follow the scroll smoothly: the shown position moves a fifth of the way to the scroll position on every frame
// (requestAnimationFrame runs a function before the browser paints the next frame, about 60 times a second)
let target_position = 0;
let shown_position = 0;
let following = false;

// Is the stage on the screen, or less than one screen away from it? Farther than that nobody can see the issues.
// (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes": the issues were placed and drawn on
// every frame of scroll, also while the reader was in the charts, the search or the method.)
function stage_is_near() {
  const box = stage.getBoundingClientRect();
  return box.bottom > -window.innerHeight && box.top < 2 * window.innerHeight;
}

function follow_scroll() {
  const distance = target_position - shown_position;
  if (Math.abs(distance) < 0.0005 || archive_reduce_motion) {
    shown_position = target_position;
  } else {
    shown_position = shown_position + distance * 0.2;
  }
  // the scroll is always followed (the lines above), so the issues are right as soon as the stage comes near again;
  // they are placed only while the stage is near, and drawn only if they have changed
  if (stage_is_near()) {
    place_issues(shown_position);
    if (issues_changed) {
      draw_issues();
    }
  }
  if (shown_position !== target_position) {
    requestAnimationFrame(follow_scroll);
  } else {
    following = false;
  }
}

// (AI-assisted, Claude Opus 5.5, 2026-12-10) While the cloud is on screen and the reader is not scrolling, redraw on every frame
// so the issues float; otherwise do nothing.
function float_loop(time) {
  float_time = time / 1000;
  const cloud_on_screen = shown_layout < 1;
  const box = steps_box.getBoundingClientRect();
  const archive_on_screen = box.top < window.innerHeight && box.bottom > 0;
  if (!following && cloud_on_screen && archive_on_screen && !archive_reduce_motion) {
    place_issues(shown_position);
    draw_issues();
  }
  requestAnimationFrame(float_loop);
}
requestAnimationFrame(float_loop);

function on_scroll() {
  target_position = scroll_position();
  if (!following) {
    following = true;
    requestAnimationFrame(follow_scroll);
  }
}


// ---------------------------------------------------------------------------
// 12. Mouse: tooltip, and click to see the pages of an issue
// ---------------------------------------------------------------------------

let finder = null;   // a d3 quadtree: it finds the issue nearest to the mouse quickly

function make_finder(layout) {
  finder = null;
  issue_under_mouse = null;
  tooltip.hidden = true;
  if (layout === null || layout < 1) {
    return;   // in the cloud the issues move all the time (2026-12-10), so the mouse finds nothing there
  }
  finder = d3.quadtree()
    .x((issue) => issue.x + issue_width / 2)
    .y((issue) => issue.y + issue_height / 2)
    .addAll(issues);
}

function issue_at_mouse(event) {
  if (finder === null) {
    return null;
  }
  const box = canvas.getBoundingClientRect();
  const issue = finder.find(event.clientX - box.left, event.clientY - box.top, 5);   // the nearest, if less than 5 px away
  if (issue === undefined) {
    return null;
  }
  return issue;
}

// On the map, the tooltip describes the whole newspaper: how many issues, and which years
function describe_newspaper(issue) {
  const newspaper = newspaper_by_lccn[issue.lccn];
  let count = 0;
  for (const other of issues) {
    if (other.lccn === issue.lccn) {
      count = count + 1;
    }
  }
  let years = newspaper.first_issue.slice(0, 4);
  if (newspaper.last_issue.slice(0, 4) !== years) {
    years = years + "–" + newspaper.last_issue.slice(0, 4);
  }
  return "<b>" + newspaper.title + "</b><br>" + newspaper.town + " · " + format_number(count) + " issues · " + years +
         "<br><span class='hint'>this issue: " + format_date(date_of_day(issue.day)) + " · click to see its pages</span>";
}

canvas.addEventListener("mousemove", (event) => {
  const issue = issue_at_mouse(event);
  if (issue !== issue_under_mouse) {
    issue_under_mouse = issue;
    draw_issues();
  }
  if (issue === null) {
    tooltip.hidden = true;
    canvas.style.cursor = "default";
    return;
  }
  const newspaper = newspaper_by_lccn[issue.lccn];
  if (labels_view === 2) {
    tooltip.innerHTML = describe_newspaper(issue);
  } else {
    tooltip.innerHTML = "<b>" + newspaper.title + "</b><br>" + issue.town + " · " + format_date(date_of_day(issue.day)) +
                        " · " + issue.number_of_pages + " pages";
  }
  // a sign that the issue can be opened (2026-12-11, AI at the author's request)
  tooltip.innerHTML = tooltip.innerHTML + '<span class="tip-hint">Click to see its pages</span>';
  const box = stage.getBoundingClientRect();
  tooltip.style.left = Math.min(event.clientX - box.left + 12, screen_width - 270) + "px";
  tooltip.style.top = event.clientY - box.top + 12 + "px";
  tooltip.hidden = false;
  canvas.style.cursor = "pointer";
});

canvas.addEventListener("mouseleave", () => {
  tooltip.hidden = true;
  issue_under_mouse = null;
  draw_issues();
});

// Click: open all the pages of the issue, side by side (images from the Library of Congress image server).
// The list of images is loaded the first time.
function open_viewer(issue) {
  const newspaper = newspaper_by_lccn[issue.lccn];
  const pages = images_data.issues[issue.number];
  const date = format_date(date_of_day(issue.day));
  document.getElementById("viewer-meta").innerHTML =
    "<strong>" + newspaper.title + "</strong>" + issue.town + " · " + date + " · " + issue.number_of_pages + " pages";

  // one image per page; a click on a page opens it bigger in a new tab
  const pages_box = document.getElementById("viewer-pages");
  pages_box.innerHTML = "";
  for (let i = 0; i < pages.images.length; i++) {
    const image_link = images_data.image_server + pages.images[i];
    const link_to_page = document.createElement("a");
    link_to_page.href = image_link + "/full/pct:50/0/default.jpg";
    link_to_page.target = "_blank";
    link_to_page.rel = "noopener";
    // a tiny copy of the page first (about 2 KB), blurred, then the real one: the blur clears when it has arrived
    // (written with AI, Claude Opus 5.5, 2026-12-11, at the author's request; style.css, "the pages viewer")
    const frame = document.createElement("span");
    frame.className = "page-frame";
    const picture = document.createElement("img");
    picture.className = "loading";
    // the tiny copy fades in when it arrives, each page a little after the one before (AI, 2026-12-11: "més gradual")
    picture.style.transitionDelay = (i * 120) + "ms";
    picture.onload = () => {
      picture.classList.add("arrived");
      picture.onload = null;
    };
    picture.src = image_link + "/full/pct:2/0/default.jpg";
    picture.alt = newspaper.title + ", " + date + ", page " + pages.page_numbers[i];
    const real_page = new Image();
    real_page.onload = () => {
      picture.src = real_page.src;
      picture.classList.add("arrived");
      picture.classList.remove("loading");
    };
    real_page.src = image_link + "/full/pct:12.5/0/default.jpg";
    frame.appendChild(picture);
    const caption = document.createElement("span");
    caption.textContent = "page " + pages.page_numbers[i];
    link_to_page.appendChild(frame);
    link_to_page.appendChild(caption);
    pages_box.appendChild(link_to_page);
  }
  // up to four pages in a row (style.css; AI, 2026-12-11)
  pages_box.style.setProperty("--per-row", Math.min(pages.images.length, 4));
  document.getElementById("viewer").hidden = false;
}

canvas.addEventListener("click", (event) => {
  const issue = issue_at_mouse(event);
  if (issue === null) {
    return;
  }
  if (images_data === null) {
    d3.json("data/images.json").then((loaded) => {
      images_data = loaded;
      open_viewer(issue);
    });
  } else {
    open_viewer(issue);
  }
});

// Close the pages: the close button, a click outside them, or the Escape key
function close_viewer() {
  document.getElementById("viewer").hidden = true;
}
document.getElementById("viewer-close").addEventListener("click", close_viewer);
document.getElementById("viewer").addEventListener("click", (event) => {
  if (event.target.id === "viewer") {
    close_viewer();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    close_viewer();
  }
});


// ---------------------------------------------------------------------------
// 13. Start: load the data, work out the layouts, and follow the scroll
// ---------------------------------------------------------------------------

// All the layouts for this screen size (the map is placed later: see ensure_map)
function make_layouts() {
  size_canvas();
  find_free_areas();
  find_issue_size();
  place_cloud();
  make_timeline();
  map_ready = false;
  labels_view = undefined;   // so the labels are drawn again
  placed_layout = null;      // and the issues placed again (section 10.4)
}

Promise.all([d3.json("data/archive.json"), d3.json("data/map.json")]).then((loaded) => {
  data = loaded[0];
  map_data = loaded[1];
  issues = data.issues;
  number_of_issues = issues.length;
  for (let i = 0; i < number_of_issues; i++) {
    issues[i].number = i;   // its place in images.json
  }
  for (const newspaper of data.newspapers) {
    newspaper_by_lccn[newspaper.lccn] = newspaper;
  }
  for (const town of data.towns) {
    const colony = colony_of_abbreviation[town.state];
    colonies_with_newspapers[colony] = true;
  }

  make_cloud();
  make_layouts();
  on_scroll();
  window.addEventListener("scroll", on_scroll, { passive: true });

  // the boxes of the texts change a little when the web fonts arrive: then work the layouts out again, as after a resize
  // (AI-assisted, Claude Opus 5.5, 2026-12-10). That resize also places the piles of the map (place_map_when_idle).
  // (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, the evident fixes": the piles were also placed here,
  // so they were placed twice every time the page opened.)
  document.fonts.ready.then(() => {
    window.dispatchEvent(new Event("resize"));
  });

  // the modern coastline, under the map.
  // Written with AI (Claude Opus 5.5, 2026-12-10, 15:02), at the author's request (PLAN.md point 12): the land of the Americas
  // (world-atlas, Natural Earth 1:50m) in two pieces, the continent (the piece that holds the middle of North America) and
  // its islands (15:10: those between 170° W and 25° W, not Europe, Africa or Asia), and the lakes of eastern North America
  // (Natural Earth 1:50m, site/data/lakes.json), cut out in the colour of the page.
  // (Changed with AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, three more points": the page used to download
  // the land of the whole world and look for those two pieces here, every time it opened. Notebook 06 (section 10) now does
  // that once and saves them in site/data/land.json. The file keeps the format of world-atlas (TopoJSON), and topojson.feature
  // turns each piece into a shape as before, so the points are the same.)
  Promise.all([d3.json("data/land.json"), d3.json("data/lakes.json")]).then((loaded) => {
    const land_file = loaded[0];
    land = {
      americas: topojson.feature(land_file, land_file.objects.americas).geometry,
      rest: topojson.feature(land_file, land_file.objects.islands).geometry,
      lakes: loaded[1],
    };
    if (map_ready) {
      draw_map();
    }
  });
});

// When the reader changes the light / dark mode: the colours again, then the map (its piles take the shades of the
// newspapers), the labels and the issues (AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode")
window.addEventListener("themechange", () => {
  read_archive_colours();
  if (data === null) {
    return;   // the data has not arrived yet: it will be drawn in the new colours
  }
  map_ready = false;
  labels_view = undefined;
  placed_layout = null;
  if (shown_layout > 0.5) {
    ensure_map();
  } else {
    place_map_when_idle();
  }
  place_issues(shown_position);
  draw_issues();
});

// When the window changes size, work the layouts out again, once it has stopped changing for 250 ms
let archive_resize_timer = null;
window.addEventListener("resize", () => {
  clearTimeout(archive_resize_timer);
  archive_resize_timer = setTimeout(() => {
    make_layouts();
    if (shown_layout > 0.5) {
      ensure_map();
    } else {
      place_map_when_idle();
    }
    place_issues(shown_position);
    draw_issues();
  }, 250);
});
