// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from ai/explorations/02-term-curves/main.js (steps 1 to 4),
// at the author's request. The line charts of the two word pairs. draw_chart is also used by js/search.js.
//
// Data: site/data/words.json (notebooks/06_site_data.ipynb):
//   months            the 168 months of 1770-1783, as text ("1770-01", ...)
//   blocks_per_month  how many text blocks each month has
//   pairs             for each word of the pairs, the share of the month's blocks that contain it (notebook 04)


// ---------------------------------------------------------------------------
// 1. Colours, formats, and the data once it arrives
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
const old_word_colour = css_colour("--old");
const new_word_colour = css_colour("--new");
const ink_colour = css_colour("--ink");   // the text of the page, for things that are not a side

const format_percent = d3.format(".2~%");   // "2.25%"
const format_axis = d3.format(".1~%");      // "1.5%", but "1%" instead of "1.0%"
const format_count = d3.format(",");
const format_month = d3.timeFormat("%B %Y");   // "July 1776"

let words_data = null;   // site/data/words.json
let months = [];         // the months as JavaScript dates, so d3 can put them on a time axis

const word_tooltip = document.getElementById("word-tooltip");


// ---------------------------------------------------------------------------
// 1b. The one base of every chart (added with AI, Claude Opus 5.5, 2026-12-10, at the author's request):
// every chart of the page starts and ends on the same month, has the same height and margins,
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
// 2. Draw one chart
// ---------------------------------------------------------------------------
// `lines` is a list like [{ name: "states", colour: new_word_colour, values: [...] }]
// (searched words also have `counts`: the number of blocks behind each value).
// options: first_month and last_month (a window of months), label_highest (label the highest month of each line),
// marks (numbered dots at the months of the quotations).

// Do two boxes ({ x, y, width, height }, as getBBox gives them) touch? (AI-assisted, Claude Opus 5.5, 2026-12-10)
function boxes_touch(a, b) {
  const margin = 2;
  return a.x < b.x + b.width + margin && b.x < a.x + a.width + margin &&
         a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;
}

function draw_chart(container_id, lines, options) {
  // empty the box, in case the chart was drawn before (when the window changes size, for example)
  const container = d3.select("#" + container_id);
  container.selectAll("*").remove();

  // 2.1 The months of this chart: all of them, or only a window (for example 1774-01 to 1778-12)
  let first = 0;
  let last = months.length - 1;
  if (options.first_month !== undefined) {
    first = words_data.months.indexOf(options.first_month);
    last = words_data.months.indexOf(options.last_month);
  }
  const chart_months = months.slice(first, last + 1);
  const chart_lines = [];
  for (const line of lines) {
    const chart_line = { name: line.name, colour: line.colour, values: line.values.slice(first, last + 1) };
    if (line.counts !== undefined) {
      chart_line.counts = line.counts.slice(first, last + 1);
    }
    chart_lines.push(chart_line);
  }

  // 2.2 The size and the time scale: the base of every chart (changed with AI, 2026-12-10)
  const width = container.node().clientWidth;
  const height = base_height();
  const margin = base_margin(width);

  const svg = container.append("svg")
    .attr("viewBox", [0, 0, width, height])
    .attr("height", height);

  // 2.3 Scales: a date -> a position from left to right; a share -> a position from bottom to top
  const x = base_x(width, margin);

  let highest_value = 0.01;
  for (const line of chart_lines) {
    highest_value = Math.max(highest_value, d3.max(line.values));
  }
  const y = d3.scaleLinear()
    .domain([0, highest_value])
    .nice()   // rounds the top of the axis to a round number
    .range([height - margin.bottom, margin.top]);

  // 2.4 The light horizontal grid with its labels on the lines (the top one says what the numbers are)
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

  // 2.5 The time axis and the Declaration of Independence
  draw_base(svg, x, width, height, margin);

  // with no lines (all the searched words removed), a short message instead
  if (chart_lines.length === 0) {
    svg.append("text")
      .attr("class", "empty")
      .attr("x", (margin.left + width - margin.right) / 2)
      .attr("y", height / 2)
      .attr("text-anchor", "middle")
      .text("Search a word to see its curve");
    return;
  }

  // 2.6 Each line: d3.line turns the values into the drawing instructions of an SVG path (value number i at month number i)
  const make_line = d3.line()
    .x((value, i) => x(chart_months[i]))
    .y((value) => y(value))
    .curve(d3.curveMonotoneX);   // a smooth curve that never overshoots the points
  for (const line of chart_lines) {
    svg.append("path")
      .attr("class", "month-line")
      .attr("stroke", line.colour)
      .attr("d", make_line(line.values));
  }

  // 2.7 The name of each line, at the height where it ends (or in a row above the chart on a narrow screen).
  // Sorted from top to bottom, and each name moved down if it is closer than 16 px to the one above.
  const names = [];
  for (const line of chart_lines) {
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

  // 2.8 The highest month of each line, with its value and month (only on the pairs)
  // AI-assisted (Claude Opus 5.5, 2026-12-10), at the author's request ("que el contingut no trepitgi altre contingut"):
  // each label tries several places around its point and keeps the first that covers no other text of the chart
  // (the grid labels, the name of the Declaration, the names of the lines, the labels already placed) and stays inside the chart.
  if (options.label_highest === true) {
    const taken = [];
    for (const node of svg.selectAll(".grid-label, .event-name, .line-name").nodes()) {
      taken.push(node.getBBox());
    }
    const tries = [
      { dx: -6, dy: -10, anchor: "end" },     // above, on the left of the point
      { dx: 6, dy: -10, anchor: "start" },    // above, on the right
      { dx: -6, dy: -26, anchor: "end" },     // higher, on the left
      { dx: 6, dy: -26, anchor: "start" },    // higher, on the right
      { dx: -8, dy: 18, anchor: "end" },      // below, on the left
      { dx: 8, dy: 18, anchor: "start" },     // below, on the right
    ];
    for (const line of chart_lines) {
      const i = d3.maxIndex(line.values);
      const point_x = x(chart_months[i]);
      const point_y = y(line.values[i]);
      svg.append("circle")
        .attr("class", "peak-dot")
        .attr("cx", point_x)
        .attr("cy", point_y)
        .attr("r", 3)
        .attr("fill", line.colour);
      const peak_label = svg.append("text")
        .attr("class", "peak-label")
        .text(format_percent(line.values[i]) + ", " + format_month(chart_months[i]));

      // try the places in order; if none is free, the first one
      let chosen = tries[0];
      for (const place of tries) {
        peak_label.attr("x", point_x + place.dx).attr("y", point_y + place.dy).attr("text-anchor", place.anchor);
        const box = peak_label.node().getBBox();
        let free = box.x >= 0 && box.x + box.width <= width && box.y >= 0;
        for (const other of taken) {
          if (boxes_touch(box, other)) {
            free = false;
          }
        }
        if (free) {
          chosen = place;
          break;
        }
      }
      peak_label.attr("x", point_x + chosen.dx).attr("y", point_y + chosen.dy).attr("text-anchor", chosen.anchor);
      taken.push(peak_label.node().getBBox());
    }
  }

  // 2.9 The numbered dots of the quotations: on the line named in the mark, at its month
  if (options.marks !== undefined) {
    for (let n = 0; n < options.marks.length; n++) {
      const mark = options.marks[n];
      const i = words_data.months.indexOf(mark.month) - first;
      let value = 0;
      for (const line of chart_lines) {
        if (line.name === mark.line) {
          value = line.values[i];
        }
      }
      svg.append("circle")
        .attr("class", "mark-dot")
        .attr("cx", x(chart_months[i]))
        .attr("cy", y(value))
        .attr("r", 9);
      svg.append("text")
        .attr("class", "mark-number")
        .attr("x", x(chart_months[i]))
        .attr("y", y(value) + 4)
        .attr("text-anchor", "middle")
        .text(n + 1);
    }
  }

  // 2.10 Hover: a vertical guide, a dot on each line and a box with the values of that month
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
      const i = d3.bisectCenter(chart_months, x.invert(mouse_x));

      guide.attr("x1", x(chart_months[i])).attr("x2", x(chart_months[i])).style("opacity", 0.4);

      dots.selectAll("*").remove();
      let html = "<b>" + format_month(chart_months[i]) + "</b>";
      for (const line of chart_lines) {
        dots.append("circle")
          .attr("class", "dot")
          .attr("cx", x(chart_months[i]))
          .attr("cy", y(line.values[i]))
          .attr("r", 4)
          .attr("fill", line.colour);
        html = html + "<div><i style='background:" + line.colour + "'></i>" + line.name + ": " + format_percent(line.values[i]);
        if (line.counts !== undefined) {
          html = html + " (" + format_count(line.counts[i]) + " of " + format_count(words_data.blocks_per_month[first + i]) + " texts)";
        }
        html = html + "</div>";
      }

      word_tooltip.innerHTML = html;
      word_tooltip.hidden = false;
      // next to the mouse, but never past the right edge of the window
      const left = Math.min(event.clientX + 16, window.innerWidth - word_tooltip.offsetWidth - 12);
      word_tooltip.style.left = left + "px";
      word_tooltip.style.top = (event.clientY + 16) + "px";
    })
    .on("mouseleave", () => {
      guide.style("opacity", 0);
      dots.selectAll("*").remove();
      word_tooltip.hidden = true;
    });
}


// ---------------------------------------------------------------------------
// 3. (The two pair line charts were removed on 2026-12-10, with AI, at the author's request: the pairs are now
//    the three tug-of-war charts of js/merritt.js. draw_chart stays for js/search.js.)
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// 4. Load the data, draw, and draw again when the window changes size
// ---------------------------------------------------------------------------

// words_ready is also used by js/search.js, which needs the months and the blocks per month
const words_ready = d3.json("data/words.json").then((loaded) => {
  words_data = loaded;
  months = [];
  for (const month of words_data.months) {
    months.push(new Date(month + "-01T00:00:00"));
  }
});


