// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from ai/explorations/02-term-curves/main.js (steps 1 to 4),
// at the author's request.
// Cleaned with AI (Claude Fable 5.2, Claude Code, 2026-12-10), at the author's request (PLAN.md, "Spec: code review and
// clean-up for the commit"): the parts that only the removed pair line charts used are gone; what is drawn did not change.
//
// Two things: the base that every chart of the page shares (colours, formats, size, grid, time axis, tooltip), also used by
// js/merritt.js and js/search.js, and draw_chart, the line chart of the search.
//
// Data: site/data/words.json (notebooks/06_site_data.ipynb):
//   months            the 168 months of 1770-1783, as text ("1770-01", ...)
//   blocks_per_month  how many text blocks each month has
//   (the file also holds `pairs`, the shares of four words from notebook 04; the page no longer draws them)


// ---------------------------------------------------------------------------
// 1. Colours, formats, the tooltip, and the data once it arrives
// ---------------------------------------------------------------------------

// the colour code of the page (2026-12-10): one colour for the British side (the word of the tie with Britain),
// one for the American side (the word of independence). They are read from the CSS variables --old and --new,
// so a colour is changed in one place only: css/style.css.
// (changed with AI, Claude Opus 5.5, 2026-12-10, at the author's request: PLAN.md, point 8; was two hex values here)
// Every colour of the page is a CSS variable in css/style.css; css_colour reads one (also used by the other scripts).
const page_style = getComputedStyle(document.documentElement);
function css_colour(name) {
  return page_style.getPropertyValue(name).trim();
}
// (changed with AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode": read again when the reader changes the
// light / dark mode, so they are let, not const; js/theme.js sends the event "themechange")
let old_word_colour = "";
let new_word_colour = "";
let ink_colour = "";      // the text of the page, for things that are not a side
function read_word_colours() {
  old_word_colour = css_colour("--old");
  new_word_colour = css_colour("--new");
  ink_colour = css_colour("--ink");
}
read_word_colours();
window.addEventListener("themechange", read_word_colours);   // before the other scripts draw again (this file is loaded first)

const format_percent = d3.format(".2~%");   // "2.25%"
const format_axis = d3.format(".1~%");      // "1.5%", but "1%" instead of "1.0%"
const format_count = d3.format(",");
const format_month = d3.timeFormat("%B %Y");   // "July 1776"

let words_data = null;   // site/data/words.json
let months = [];         // the months as JavaScript dates, so d3 can put them on a time axis

// the one tooltip of every chart: shown next to the mouse, but never past the right or the left edge of the window
// (the left edge added with AI, Claude Opus 5.5, 2026-12-10, 20:39, at the author's request: on a phone a long
// quotation pushed the box off the screen on the left; PLAN.md, "Spec: the tooltip of the charts on a phone")
const word_tooltip = document.getElementById("word-tooltip");

function show_tooltip(event, html) {
  word_tooltip.innerHTML = html;
  word_tooltip.hidden = false;
  // measure the box at the left of the window, so its width does not depend on where it was before
  word_tooltip.style.left = "0px";
  let left = Math.min(event.clientX + 16, window.innerWidth - word_tooltip.offsetWidth - 12);
  if (left < 12) {
    left = 12;
  }
  word_tooltip.style.left = left + "px";
  word_tooltip.style.top = (event.clientY + 16) + "px";
}

function hide_tooltip() {
  word_tooltip.hidden = true;
}


// ---------------------------------------------------------------------------
// 1b. The one base of every chart (added with AI, Claude Opus 5.5, 2026-12-10, at the author's request):
// every chart of the page starts and ends on the same month, has the same height and margins, the same grid,
// and shows the Declaration of Independence on the same line, so the reader learns the frame once.
// ---------------------------------------------------------------------------
const base_start = new Date("1770-01-01T00:00:00");
const base_end = new Date("1783-12-01T00:00:00");
const declaration_day = new Date("1776-07-04T00:00:00");

function base_height() {
  // half the height of the window, between 260 and 320 pixels (less on a low screen, such as a phone held sideways)
  return Math.round(Math.min(320, Math.max(260, window.innerHeight * 0.45), window.innerHeight * 0.75));
}

function base_margin(width) {
  // the names of the lines go in the right margin
  let right = 160;
  if (width < 600) {
    right = 104;
  }
  return { top: 44, right: right, bottom: 28, left: 8 };
}

function base_x(width, margin) {
  return d3.scaleTime().domain([base_start, base_end]).range([margin.left, width - margin.right]);
}

// the light horizontal grid, with its labels on the lines (the top one says what the numbers are);
// y is the scale of the chart: a share -> a position from bottom to top
function draw_grid(svg, y, width, margin) {
  const ticks = y.ticks(4);
  for (let i = 0; i < ticks.length; i++) {
    svg.append("line")
      .attr("class", "grid-line")
      .attr("x1", margin.left)
      .attr("x2", width - margin.right)
      .attr("y1", y(ticks[i]))
      .attr("y2", y(ticks[i]));
    let label = format_axis(ticks[i]);
    if (i === ticks.length - 1) {
      label = label + " of the month’s texts";
    }
    if (ticks[i] > 0) {
      svg.append("text")
        .attr("class", "grid-label")
        .attr("x", margin.left)
        .attr("y", y(ticks[i]) - 6)
        .text(label);
    }
  }
}

// the time axis (one tick a year, two on a narrow screen) and the Declaration, with its name
function draw_base(svg, x, width, height, margin) {
  let years_between_ticks = 1;
  if (width < 700) {
    years_between_ticks = 2;
  }
  svg.append("g")
    .attr("class", "axis")
    .attr("transform", "translate(0," + (height - margin.bottom) + ")")
    .call(d3.axisBottom(x).ticks(d3.timeYear.every(years_between_ticks)).tickFormat(d3.timeFormat("%Y")).tickSizeOuter(0));

  let declaration_name = "Declaration of Independence, 4 July 1776";
  if (width < 600) {
    declaration_name = "Declaration, July 1776";
  }
  svg.append("line")
    .attr("class", "event-line")
    .attr("x1", x(declaration_day))
    .attr("x2", x(declaration_day))
    .attr("y1", margin.top - 26)
    .attr("y2", height - margin.bottom);
  svg.append("text")
    .attr("class", "event-name")
    .attr("x", x(declaration_day) + 6)
    .attr("y", margin.top - 14)   // above the chart, never on it
    .text(declaration_name);
}


// ---------------------------------------------------------------------------
// 2. Draw the line chart of the search
// ---------------------------------------------------------------------------
// `lines` is a list with one line per searched word, like
// [{ name: "liberty", colour: "#81cae1", values: [...], counts: [...] }]:
// `values` is the share of each month's texts with the word, `counts` the number of texts behind each share.

function draw_chart(container_id, lines) {
  // empty the box, in case the chart was drawn before (when the window changes size, for example)
  const container = d3.select("#" + container_id);
  container.selectAll("*").remove();

  // 2.1 The size: the base of every chart
  const width = container.node().clientWidth;
  const height = base_height();
  const margin = base_margin(width);
  // on a narrow screen the names of the lines go in a row above the chart (2.5), so the right margin is not needed
  // (responsive audit, AI, Claude Opus 5.5, 2026-12-11: the years of the axis ran into each other on a phone)
  if (width < 600) {
    margin.right = 16;
  }

  const svg = container.append("svg")
    .attr("viewBox", [0, 0, width, height])
    .attr("height", height);

  // 2.2 Scales: a date -> a position from left to right; a share -> a position from bottom to top
  const x = base_x(width, margin);

  let highest_value = 0.01;
  for (const line of lines) {
    highest_value = Math.max(highest_value, d3.max(line.values));
  }
  const y = d3.scaleLinear()
    .domain([0, highest_value])
    .nice()   // rounds the top of the axis to a round number
    .range([height - margin.bottom, margin.top]);

  // 2.3 The grid with its labels, the time axis and the Declaration of Independence
  draw_grid(svg, y, width, margin);
  draw_base(svg, x, width, height, margin);

  // with no lines (all the searched words removed), a short message instead
  if (lines.length === 0) {
    svg.append("text")
      .attr("class", "empty")
      .attr("x", (margin.left + width - margin.right) / 2)
      .attr("y", height / 2)
      .attr("text-anchor", "middle")
      .text("Search a word to see its curve");
    return;
  }

  // 2.4 Each line: d3.line turns the values into the drawing instructions of an SVG path (value number i at month number i)
  const make_line = d3.line()
    .x((value, i) => x(months[i]))
    .y((value) => y(value))
    .curve(d3.curveMonotoneX);   // a smooth curve that never overshoots the points
  for (const line of lines) {
    svg.append("path")
      .attr("class", "month-line")
      .attr("stroke", line.colour)
      .attr("d", make_line(line.values));
  }

  // 2.5 The name of each line, at the height where it ends (or in a row above the chart on a narrow screen).
  // Sorted from top to bottom, and each name moved down if it is closer than 16 px to the one above.
  const names = [];
  for (const line of lines) {
    names.push({ line: line, y: y(line.values[line.values.length - 1]) });
  }
  names.sort((a, b) => a.y - b.y);
  for (let i = 1; i < names.length; i++) {
    if (names[i].y - names[i - 1].y < 16) {
      names[i].y = names[i - 1].y + 16;
    }
  }
  let next_name_x = margin.left;
  for (let i = 0; i < names.length; i++) {
    const name = svg.append("text")
      .attr("class", "line-name")
      .attr("fill", names[i].line.colour)
      .text(names[i].line.name);
    if (width < 600) {
      name.attr("x", next_name_x).attr("y", 14);
      next_name_x = next_name_x + name.node().getComputedTextLength() + 16;
    } else {
      name.attr("x", width - margin.right + 8).attr("y", names[i].y + 4);
    }
  }

  // 2.6 Hover: a vertical guide, a dot on each line and a box with the values of that month
  const guide = svg.append("line")
    .attr("class", "guide")
    .attr("y1", margin.top)
    .attr("y2", height - margin.bottom)
    .style("opacity", 0);
  const dots = svg.append("g");

  // an invisible rectangle over the chart that listens to the mouse
  svg.append("rect")
    .attr("x", margin.left)
    .attr("y", margin.top)
    .attr("width", width - margin.left - margin.right)
    .attr("height", height - margin.top - margin.bottom)
    .attr("fill", "transparent")
    .on("mousemove", (event) => {
      // d3.pointer gives the mouse position; x.invert turns it into a date; d3.bisectCenter finds the closest month
      const mouse_x = d3.pointer(event)[0];
      const i = d3.bisectCenter(months, x.invert(mouse_x));

      guide
        .attr("x1", x(months[i]))
        .attr("x2", x(months[i]))
        .style("opacity", 0.4);

      dots.selectAll("*").remove();
      let html = "<b>" + format_month(months[i]) + "</b>";
      for (const line of lines) {
        dots.append("circle")
          .attr("class", "dot")
          .attr("cx", x(months[i]))
          .attr("cy", y(line.values[i]))
          .attr("r", 4)
          .attr("fill", line.colour);
        html = html + "<div><i style='background:" + line.colour + "'></i>" + line.name + ": " + format_percent(line.values[i]);
        html = html + " (" + format_count(line.counts[i]) + " of " + format_count(words_data.blocks_per_month[i]) + " texts)";
        html = html + "</div>";
      }
      show_tooltip(event, html);
    })
    .on("mouseleave", () => {
      guide.style("opacity", 0);
      dots.selectAll("*").remove();
      hide_tooltip();
    });
}


// ---------------------------------------------------------------------------
// 3. Load the data
// ---------------------------------------------------------------------------

// words_ready is also used by js/search.js, which needs the months and the blocks per month
const words_ready = d3.json("data/words.json").then((loaded) => {
  words_data = loaded;
  months = [];
  for (const month of words_data.months) {
    months.push(new Date(month + "-01T00:00:00"));
  }
});
