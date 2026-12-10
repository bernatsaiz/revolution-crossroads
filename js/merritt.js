// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from the static charts of notebooks/05_merritt_terms.ipynb,
// at the author's request (exception "the final version" in AGENTS.md; spec in PLAN.md, "Merritt's charts in d3 on the site").
// Two charts: three pairs of words (a difference chart on a 3-month average), and Merritt's five groups in one chart.
// It uses format_percent, format_month and word_tooltip from js/words.js, which loads first.
//
// Data: site/data/merritt.json (notebooks/06_site_data.ipynb, section 8):
//   months, years   the 168 months and the 14 years of 1770-1783
//   terms           the 26 names of Merritt, each with its group (1-5) and kind (land or people)
//   month, year     for each name, group ("land 1" ... "people 5") and pair word ("pair: states"), the share of the blocks


// ---------------------------------------------------------------------------
// 1. Colours, the state of the controls, and the data once it arrives
// ---------------------------------------------------------------------------

// the three pairs: the word of the tie with Britain in the British colour, the word of independence in the American colour
// (changed with AI, Claude Opus 5.5, 2026-12-10, at the author's request; was grey and ochre)
// (changed with AI, Claude Opus 5.5, 2026-12-10, PLAN.md point 8: the two colours come from the CSS variables, read in js/words.js)
const tug_old_colour = old_word_colour;
const tug_new_colour = new_word_colour;

let merritt_data = null;
const merritt_dates = { month: [], year: [] };   // the months and years as JavaScript dates

const format_year = d3.timeFormat("%Y");


// ---------------------------------------------------------------------------
// 2. Shared pieces: the size of a chart, the time axis, the Declaration, the tooltip
// ---------------------------------------------------------------------------

function make_svg(container, height, margin) {
  const width = container.node().clientWidth;
  const svg = container.append("svg")
    .attr("viewBox", [0, 0, width, height])
    .attr("height", height);
  return { svg: svg, width: width };
}

// (draw_time_axis and draw_declaration were replaced on 2026-12-10 by draw_base in js/words.js, the same for every chart)

function show_tooltip(event, html) {
  word_tooltip.innerHTML = html;
  word_tooltip.hidden = false;
  const left = Math.min(event.clientX + 16, window.innerWidth - word_tooltip.offsetWidth - 12);
  word_tooltip.style.left = left + "px";
  word_tooltip.style.top = (event.clientY + 16) + "px";
}

function hide_tooltip() {
  word_tooltip.hidden = true;
}

function date_label(date, step) {
  if (step === "year") {
    return format_year(date);
  }
  return format_month(date);
}


// ---------------------------------------------------------------------------
// 3. The three pairs (rewritten with AI, Claude Opus 5.5, Claude Code, 2026-12-10, at the author's request)
// ---------------------------------------------------------------------------
// A difference chart per pair on the base of every chart. Hovering a month shows a text of that month with the word that wins
// (data/quotes.json, notebook 06 section 9). (Tug of war and difference chart compared with readers, 11:02-11:10.)

// how many months the average takes: the month itself and the one before and after (the author to confirm)
const average_window = 1;

// the average of each month with its neighbours; at the two ends there are fewer months, so it uses the ones there are
function moving_average(values) {
  const averaged = [];
  for (let i = 0; i < values.length; i++) {
    let total = 0;
    let count = 0;
    for (let j = i - average_window; j <= i + average_window; j++) {
      if (j >= 0 && j < values.length && values[j] !== null) {
        total = total + values[j];
        count = count + 1;
      }
    }
    if (count > 0) {
      averaged.push(total / count);
    } else {
      averaged.push(null);
    }
  }
  return averaged;
}

let quotes_data = null;   // site/data/quotes.json: for each word, one text per month

// the text of the month for a word; if that month has none, the nearest month up to two months away
function quote_near(word, month_index) {
  if (quotes_data === null || quotes_data[word] === undefined) {
    return null;   // texts exist only for the words of the three pairs
  }
  for (const step of [0, -1, 1, -2, 2]) {
    const i = month_index + step;
    if (i >= 0 && i < merritt_data.months.length) {
      const quote = quotes_data[word][merritt_data.months[i]];
      if (quote !== undefined) {
        return quote;
      }
    }
  }
  return null;
}

// The difference chart (chosen by the author on 2026-12-10, 11:10, after a reader test of four versions in
// ai/explorations/06-pair-chart-test/): two lines, how much each word is used (share of the month's texts, 3-month average),
// and the gap between them in the colour of the word used more, the "balance" of Playfair's trade charts (1786).
// The gap is coloured with two clip paths, as in the D3 example "Difference chart" (Mike Bostock,
// https://observablehq.com/@d3/difference-chart, adapted): the area under the old line is kept only above the new
// line (the old word wins there), and the area above the old line only below the new line (the new word wins).
let clip_counter = 0;   // each chart needs its own clip names

// old_key and new_key: the series in merritt.json ("pair: colonies" for a pair; "land british" for Merritt's sides)
function draw_difference(container_id, old_word, new_word, old_key, new_key) {
  const container = d3.select("#" + container_id);
  container.selectAll("*").remove();

  // 3.1 The values: each word by month, on the 3-month average
  const dates = merritt_dates.month;
  const old_values = moving_average(merritt_data.month[old_key]);
  const new_values = moving_average(merritt_data.month[new_key]);

  // 3.2 Size and scales: the base of every chart
  const width = container.node().clientWidth;
  const height = base_height();
  const margin = base_margin(width);
  margin.right = 16;   // no line names at the right end, so the chart takes the whole width (AI, 2026-12-10, 14:05)
  const made = make_svg(container, height, margin);
  const svg = made.svg;
  const x = base_x(width, margin);
  let highest = 0.0001;
  for (let i = 0; i < dates.length; i++) {
    highest = Math.max(highest, old_values[i], new_values[i]);
  }
  const y = d3.scaleLinear().domain([0, highest]).nice().range([height - margin.bottom, margin.top]);

  // 3.3 The grid, with its labels (the top one says what the numbers are), the time axis and the Declaration
  const ticks = y.ticks(4);
  for (let i = 0; i < ticks.length; i++) {
    svg.append("line").attr("class", "grid-line")
      .attr("x1", margin.left).attr("x2", width - margin.right)
      .attr("y1", y(ticks[i])).attr("y2", y(ticks[i]));
    let label = format_axis(ticks[i]);
    if (i === ticks.length - 1) {
      label = label + " of the month’s texts";
    }
    if (ticks[i] > 0) {
      svg.append("text").attr("class", "grid-label")
        .attr("x", margin.left).attr("y", y(ticks[i]) - 6).text(label);
    }
  }
  draw_base(svg, x, width, height, margin);

  // 3.4 The gap between the two lines, in the colour of the word that wins
  clip_counter = clip_counter + 1;
  const above_new = "above-new-" + clip_counter;
  const below_new = "below-new-" + clip_counter;
  const area = (y0, values) => d3.area().curve(d3.curveMonotoneX).x((value, i) => x(dates[i])).y0(y0).y1((value) => y(value))(values);
  const defs = svg.append("defs");
  defs.append("clipPath").attr("id", above_new).append("path").attr("d", area(0, new_values));
  defs.append("clipPath").attr("id", below_new).append("path").attr("d", area(height, new_values));
  svg.append("path").attr("class", "gap").attr("fill", tug_old_colour).attr("clip-path", "url(#" + above_new + ")").attr("d", area(height, old_values));
  svg.append("path").attr("class", "gap").attr("fill", tug_new_colour).attr("clip-path", "url(#" + below_new + ")").attr("d", area(0, old_values));

  // 3.5 The two lines on top
  const make_line = d3.line().curve(d3.curveMonotoneX).x((value, i) => x(dates[i])).y((value) => y(value));
  svg.append("path").attr("class", "month-line").attr("stroke", tug_old_colour).attr("d", make_line(old_values));
  svg.append("path").attr("class", "month-line").attr("stroke", tug_new_colour).attr("d", make_line(new_values));

  // 3.6 No names at the right end of the lines: the words of the two sides are listed above every chart
  // (removed with AI, Claude Opus 5.5, 2026-12-10, 13:58 and 14:05, at the author's request)


  // 3.7 Hover: the two values of the month, and a text of that month with the word that wins
  const guide = svg.append("line").attr("class", "guide")
    .attr("y1", margin.top).attr("y2", height - margin.bottom).style("opacity", 0);
  const dots = svg.append("g");
  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", width - margin.left - margin.right).attr("height", height - margin.top - margin.bottom)
    .attr("fill", "transparent")
    .on("mousemove", (event) => {
      const i = d3.bisectCenter(dates, x.invert(d3.pointer(event)[0]));
      guide.attr("x1", x(dates[i])).attr("x2", x(dates[i])).style("opacity", 0.4);
      dots.selectAll("*").remove();
      dots.append("circle").attr("cx", x(dates[i])).attr("cy", y(old_values[i])).attr("r", 4).attr("fill", tug_old_colour);
      dots.append("circle").attr("cx", x(dates[i])).attr("cy", y(new_values[i])).attr("r", 4).attr("fill", tug_new_colour);

      let winner = new_word;
      let winner_colour = tug_new_colour;
      if (old_values[i] > new_values[i]) {
        winner = old_word;
        winner_colour = tug_old_colour;
      }
      let html = "<b>" + format_month(dates[i]) + "</b>";
      html = html + "<div><i style='background:" + tug_old_colour + "'></i>" + old_word + ": " + format_percent(old_values[i]) + " of the texts</div>";
      html = html + "<div><i style='background:" + tug_new_colour + "'></i>" + new_word + ": " + format_percent(new_values[i]) + " of the texts</div>";
      // the names charts (data-kind): the names of each side instead of a text (AI, 2026-12-10, 13:18)
      const kind = document.getElementById(container_id).dataset.kind;
      if (kind !== undefined) {
        html = html + "<div class='tip-source'>British names: " + side_words(kind, [1, 2, 3]).join(", ") + "</div>";
        html = html + "<div class='tip-source'>American names: " + side_words(kind, [4, 5]).join(", ") + "</div>";
      }
      const quote = quote_near(winner, i);
      if (old_values[i] + new_values[i] > 0 && quote !== null) {
        html = html + "<p class='tip-quote' style='border-color:" + winner_colour + "'>“" + quote.text + "”</p>";
        // 16:30 (AI, Claude Opus 5.5, Claude Code, at the author's request): "machine-read, not checked" moved to the method section
        html = html + "<div class='tip-source'>" + format_month(new Date(quote.date + "T00:00:00")) + " · " + quote.newspaper + "</div>";
      }
      show_tooltip(event, html);
    })
    .on("mouseleave", () => {
      guide.style("opacity", 0);
      dots.selectAll("*").remove();
      hide_tooltip();
    });
  svg.selectAll(".grid-label, .event-name").raise();   // the labels above the lines (AI, 2026-12-10)
  svg.select("rect[fill='transparent']").raise();      // and the hover area above everything
}

function draw_all_tugs() {
  for (const chart of document.querySelectorAll(".tug-chart")) {
    // the series: given in the HTML (data-old-key, data-new-key), or the words of a pair
    let old_key = "pair: " + chart.dataset.old;
    let new_key = "pair: " + chart.dataset.new;
    if (chart.dataset.oldKey !== undefined) {
      old_key = chart.dataset.oldKey;
      new_key = chart.dataset.newKey;
    }
    draw_difference(chart.id, chart.dataset.old, chart.dataset.new, old_key, new_key);
  }
}


// ---------------------------------------------------------------------------
// 4. British or American names (written with AI, Claude Opus 5.5, Claude Code, 2026-12-10, at the author's request;
// replaces the chart of Merritt's five groups)
// ---------------------------------------------------------------------------
// One chart for the names of the land and one for the names of the people, each name a band with its own button above
// the chart. Changed 12:28 at the author's request (PLAN.md 2c): the two sides as a mirror on the common base, American
// names (groups 4-5) stacked upwards from a zero line in shades of the American colour, British names (Merritt's groups 1-3) stacked downwards in
// shades of the British colour, on one scale. Only the three most used names of each side are drawn (12:40, at the author's request: the rarer
// names are 0.2-5% of their side and change nothing; ai/tool-scripts/2026-12-10_names_without_rarer.py).
// The same 3-month average and the same smoothing as the pairs. "country" is left out, as in notebook 05.

const names_per_side = 3;

// a lighter or darker version of the side colour (lightness only, so every band is a shade of the same colour
// and follows the CSS variables --old and --new)
// (changed with AI, Claude Opus 5.5, 2026-12-10, PLAN.md point 8: the British shades only get darker and the American
// ones stay light, so no British band looks like an American one, also for colour-blind readers; every shade is at
// least 3:1 against the page)
function band_colour(colour, n) {
  let shades = [0, 0.09, -0.07, 0.045];        // American: the gold, lighter, a little darker, in between
  if (colour === old_word_colour) {
    shades = [0, -0.07, -0.14, -0.035];        // British: the green, darker, darker still, in between
  }
  const base = d3.hsl(colour);
  base.l = Math.max(0.25, Math.min(0.9, base.l + shades[n % shades.length]));
  return base.formatHex();
}

function draw_names(container_id) {
  const container = d3.select("#" + container_id);
  container.selectAll("*").remove();
  const kind = container.node().dataset.kind;
  const dates = merritt_dates.month;

  // 4.1 The bands: for each side, its three most used names
  const bands = [];
  const sides = [
    { name: "British", colour: tug_old_colour, groups: [1, 2, 3] },
    { name: "American", colour: tug_new_colour, groups: [4, 5] },
  ];
  for (const side of sides) {
    const terms = [];
    for (const term of merritt_data.terms) {
      if (term.kind === kind && term.term !== "country" && side.groups.includes(term.group)) {
        const values = moving_average(merritt_data.month[term.term]);
        terms.push({ name: term.term, values: values, total: d3.sum(values) });
      }
    }
    terms.sort((a, b) => b.total - a.total);
    // each band has a name (its id) and a label for the reader: the word searched, in quotation marks
    for (let n = 0; n < terms.length && n < names_per_side; n++) {
      bands.push({ name: terms[n].name, label: "“" + terms[n].name + "”", side: side.name,
        colour: band_colour(side.colour, n), values: terms[n].values });
    }
  }
  // the most used name of each side at the bottom of its panel (the order of `bands` is already that one)

  // 4.2 Stack the bands of each side upwards from zero (changed 12:58 at the author's request: the British names
  // no longer go downwards, which looked like negative values; each side has its own panel, both growing upwards)
  const tops = { British: new Array(dates.length).fill(0), American: new Array(dates.length).fill(0) };
  for (const band of bands) {
    const edges = tops[band.side];
    band.y0 = edges.slice();
    band.y1 = [];
    for (let i = 0; i < dates.length; i++) {
      edges[i] = edges[i] + band.values[i];
      band.y1.push(edges[i]);
    }
  }

  // 4.3 Above the chart, one row per side: the name of the side (a label, not a button: the side is already seen in
  // the chart), then one button per name; hovering or clicking a name lights its band and dims the others
  // (the chart itself never changes).
  const keys = container.append("div").attr("class", "name-keys");
  for (const side of [sides[1], sides[0]]) {   // American first, in the order of the panels
    const row = keys.append("div").attr("class", "name-key-row");
    row.append("span").attr("class", "name-side").style("color", side.colour).text(side.name + " names");
    for (const band of bands) {
      if (band.side === side.name) {
        row.append("button").attr("class", "name-key").attr("data-band", band.name)
          .style("--key", band.colour).text(band.label);
      }
    }
  }

  // 4.4 Size and scales: the base of every chart (same margins, start and end as the pairs), taller here because it
  // holds two panels: American names on top, British names below, one scale for both, so bands of the same height
  // are the same share
  const width = container.node().clientWidth;
  const height = Math.round(base_height() * 1.45);
  const margin = base_margin(width);
  const made = make_svg(container, height, margin);
  const svg = made.svg;
  const x = base_x(width, margin);
  const panel_gap = 26;
  const panel_height = (height - margin.top - margin.bottom - panel_gap) / 2;
  const highest = Math.max(d3.max(tops.British), d3.max(tops.American));
  const y_side = {
    American: d3.scaleLinear().domain([0, highest]).nice().range([margin.top + panel_height, margin.top]),
    British: d3.scaleLinear().domain([0, highest]).nice().range([height - margin.bottom, height - margin.bottom - panel_height]),
  };

  // 4.4 The grid of each panel (its zero line a little stronger)
  for (const side of sides) {
    const y = y_side[side.name];
    const ticks = y.ticks(3);
    for (let i = 0; i < ticks.length; i++) {
      let line_class = "grid-line";
      if (ticks[i] === 0) {
        line_class = "grid-line zero-line";
      }
      svg.append("line").attr("class", line_class)
        .attr("x1", margin.left).attr("x2", width - margin.right).attr("y1", y(ticks[i])).attr("y2", y(ticks[i]));
    }
  }

  // 4.5 The bands, with the same smoothing as every chart, each in the panel of its side
  // The same look as the pairs: a translucent fill and a line on the outer edge of each band
  // (changed 12:35 at the author's request: no dark strokes between the bands, the line style of the pairs)
  for (const band of bands) {
    const y = y_side[band.side];
    const area = d3.area().curve(d3.curveMonotoneX)
      .x((value, i) => x(dates[i])).y0((value) => y(value[0])).y1((value) => y(value[1]));
    const edge = d3.line().curve(d3.curveMonotoneX).x((value, i) => x(dates[i])).y((value) => y(value));
    const points = [];
    for (let i = 0; i < dates.length; i++) {
      points.push([band.y0[i], band.y1[i]]);
    }
    const group = svg.append("g").attr("class", "name-band").datum(band);
    group.append("path").attr("class", "gap").attr("fill", band.colour).attr("d", area(points));
    group.append("path").attr("class", "month-line").attr("stroke", band.colour).attr("d", edge(band.y1));
  }

  // 4.6 Light one side or one name: the other bands are dimmed. A click keeps it lit; hovering only shows it.
  let kept = null;
  function light(choice) {
    svg.selectAll(".name-band").classed("dimmed", (band) => {
      if (choice === null) {
        return false;
      }
      return !(band.side === choice || band.name === choice);
    });
    keys.selectAll(".name-key").classed("on", function () {
      return choice !== null && (this.dataset.side === choice || this.dataset.band === choice);
    });
  }
  keys.selectAll(".name-key")
    .on("mouseenter", function () { light(this.dataset.side || this.dataset.band); })
    .on("mouseleave", () => light(kept))
    .on("click", function () {
      const choice = this.dataset.side || this.dataset.band;
      if (kept === choice) {
        kept = null;
      } else {
        kept = choice;
      }
      light(kept);
    });

  // the grid labels of each panel (the top one of the American panel says what the numbers are)
  for (const side of sides) {
    const y = y_side[side.name];
    const ticks = y.ticks(3);
    for (let i = 0; i < ticks.length; i++) {
      let label = format_axis(ticks[i]);
      if (i === ticks.length - 1 && side.name === "American") {
        label = label + " of the month’s texts";
      }
      if (ticks[i] > 0) {
        svg.append("text").attr("class", "grid-label").attr("x", margin.left).attr("y", y(ticks[i]) - 6).text(label);
      }
    }
  }
  draw_base(svg, x, width, height, margin);

  // the name of each panel in the right margin, like the names of the lines in the pairs, next to its zero line
  svg.append("text").attr("class", "line-name").attr("fill", tug_new_colour)
    .attr("x", width - margin.right + 8).attr("y", y_side.American(0) - 6).text("American names");
  svg.append("text").attr("class", "line-name").attr("fill", tug_old_colour)
    .attr("x", width - margin.right + 8).attr("y", y_side.British(0) - 6).text("British names");

  // 4.7 Hover: the name under the mouse and its value that month
  const guide = svg.append("line").attr("class", "guide")
    .attr("y1", margin.top).attr("y2", height - margin.bottom).style("opacity", 0);
  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", width - margin.left - margin.right).attr("height", height - margin.top - margin.bottom)
    .attr("fill", "transparent")
    .on("mousemove", (event) => {
      const [mouse_x, mouse_y] = d3.pointer(event);
      const i = d3.bisectCenter(dates, x.invert(mouse_x));
      guide.attr("x1", x(dates[i])).attr("x2", x(dates[i])).style("opacity", 0.4);
      // which panel the mouse is in, and the share at that height
      let panel = "British";
      if (mouse_y < margin.top + panel_height + panel_gap / 2) {
        panel = "American";
      }
      const share = y_side[panel].invert(mouse_y);
      let html = "<b>" + format_month(dates[i]) + "</b>";
      for (const band of bands) {
        const inside = band.side === panel && share >= band.y0[i] && share <= band.y1[i];
        if (inside && kept === null) {
          light(band.name);
        }
        if (inside) {
          html = html + "<div><i style='background:" + band.colour + "'></i>" + band.label + ": " + format_percent(band.values[i]) + " of the texts</div>";
        }
      }
      let british_total = 0;
      let american_total = 0;
      for (const band of bands) {
        if (band.side === "British") {
          british_total = british_total + band.values[i];
        } else {
          american_total = american_total + band.values[i];
        }
      }
      html = html + "<div class='tip-source'>all British names " + format_percent(british_total) + " · all American names " + format_percent(american_total) + "</div>";
      show_tooltip(event, html);
    })
    .on("mouseleave", () => {
      guide.style("opacity", 0);
      hide_tooltip();
      light(kept);
    });
}

function draw_all_names() {
  for (const chart of document.querySelectorAll(".names-chart")) {
    draw_names(chart.id);
  }
}


// ---------------------------------------------------------------------------
// 5. British or American names as a balance (written with AI, Claude Opus 5.5, Claude Code, 2026-12-10, 13:08,
// at the author's request: a different kind of chart from the pairs, read without a paragraph; PLAN.md 2c)
// ---------------------------------------------------------------------------
// Each month, of all of Merritt's names found (for the land, or for the people), the part that is British (bottom)
// and the part that is American (top). Merritt's own measure, the American share of all names (1965), here with the
// share of texts of each side instead of single mentions. Same base, 3-month average and smoothing as every chart.

// the names of each side, for the hover (the most used first)
function side_words(kind, groups) {
  const words = [];
  for (const term of merritt_data.terms) {
    if (term.kind === kind && term.term !== "country" && groups.includes(term.group)) {
      words.push({ name: term.term, total: d3.sum(merritt_data.month[term.term]) });
    }
  }
  words.sort((a, b) => b.total - a.total);
  const names = [];
  for (const word of words) {
    if (word.total > 0) {
      names.push(word.name);
    }
  }
  return names;
}

function draw_balance(container_id) {
  const container = d3.select("#" + container_id);
  container.selectAll("*").remove();
  const kind = container.node().dataset.kind;
  const dates = merritt_dates.month;

  // 5.1 The values: the British part of all the names of the month (3-month average of each side first)
  const british = moving_average(merritt_data.month[kind + " british"]);
  const american = moving_average(merritt_data.month[kind + " american"]);
  const british_part = [];
  for (let i = 0; i < dates.length; i++) {
    if (british[i] + american[i] > 0) {
      british_part.push(british[i] / (british[i] + american[i]));
    } else {
      british_part.push(0.5);   // a month with no names at all: drawn as an even split
    }
  }

  // 5.2 Size and scales: the base of every chart; the height is the whole of the names, 0 to 100%
  const width = container.node().clientWidth;
  const height = base_height();
  const margin = base_margin(width);
  const made = make_svg(container, height, margin);
  const svg = made.svg;
  const x = base_x(width, margin);
  const y = d3.scaleLinear().domain([0, 1]).range([height - margin.bottom, margin.top]);

  // 5.3 The two parts: British from the bottom up to the line, American from the line to the top
  const british_area = d3.area().curve(d3.curveMonotoneX)
    .x((value, i) => x(dates[i])).y0(y(0)).y1((value) => y(value));
  const american_area = d3.area().curve(d3.curveMonotoneX)
    .x((value, i) => x(dates[i])).y0((value) => y(value)).y1(y(1));
  svg.append("path").attr("class", "gap").attr("fill", tug_old_colour).attr("d", british_area(british_part));
  svg.append("path").attr("class", "gap").attr("fill", tug_new_colour).attr("d", american_area(british_part));
  const make_line = d3.line().curve(d3.curveMonotoneX).x((value, i) => x(dates[i])).y((value) => y(value));
  svg.append("path").attr("class", "month-line").attr("stroke", ink_colour).attr("d", make_line(british_part));

  // 5.4 The half-way line, the time axis and the Declaration
  svg.append("line").attr("class", "grid-line zero-line")
    .attr("x1", margin.left).attr("x2", width - margin.right).attr("y1", y(0.5)).attr("y2", y(0.5));
  svg.append("text").attr("class", "grid-label").attr("x", margin.left).attr("y", y(0.5) - 6).text("half of the names");
  draw_base(svg, x, width, height, margin);

  // 5.5 The names of the two sides in the right margin, at the height of their part in the last month
  const last = british_part[british_part.length - 1];
  svg.append("text").attr("class", "line-name").attr("fill", tug_new_colour)
    .attr("x", width - margin.right + 8).attr("y", y((last + 1) / 2) + 4).text("American names");
  svg.append("text").attr("class", "line-name").attr("fill", tug_old_colour)
    .attr("x", width - margin.right + 8).attr("y", Math.max(y(last / 2) + 4, y((last + 1) / 2) + 20)).text("British names");

  // 5.6 Hover: the month, the two parts, and the names of each side
  const british_words = side_words(kind, [1, 2, 3]);
  const american_words = side_words(kind, [4, 5]);
  const guide = svg.append("line").attr("class", "guide")
    .attr("y1", margin.top).attr("y2", height - margin.bottom).style("opacity", 0);
  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", width - margin.left - margin.right).attr("height", height - margin.top - margin.bottom)
    .attr("fill", "transparent")
    .on("mousemove", (event) => {
      const i = d3.bisectCenter(dates, x.invert(d3.pointer(event)[0]));
      guide.attr("x1", x(dates[i])).attr("x2", x(dates[i])).style("opacity", 0.4);
      let html = "<b>" + format_month(dates[i]) + "</b>";
      html = html + "<div><i style='background:" + tug_new_colour + "'></i>American names: " + Math.round((1 - british_part[i]) * 100) + "% of the names</div>";
      html = html + "<div class='tip-source'>" + american_words.join(", ") + "</div>";
      html = html + "<div><i style='background:" + tug_old_colour + "'></i>British names: " + Math.round(british_part[i] * 100) + "% of the names</div>";
      html = html + "<div class='tip-source'>" + british_words.join(", ") + "</div>";
      show_tooltip(event, html);
    })
    .on("mouseleave", () => {
      guide.style("opacity", 0);
      hide_tooltip();
    });
}

function draw_all_balances() {
  for (const chart of document.querySelectorAll(".balance-chart")) {
    draw_balance(chart.id);
  }
}


// ---------------------------------------------------------------------------
// 6. Load the data, draw, and draw again when the window changes size
// ---------------------------------------------------------------------------

Promise.all([d3.json("data/merritt.json"), d3.json("data/quotes.json")]).then(([loaded, loaded_quotes]) => {
  merritt_data = loaded;
  quotes_data = loaded_quotes;
  merritt_dates.month = [];
  for (const month of merritt_data.months) {
    merritt_dates.month.push(new Date(month + "-01T00:00:00"));
  }
  merritt_dates.year = [];
  for (const year of merritt_data.years) {
    merritt_dates.year.push(new Date(year + "-07-01T00:00:00"));   // the middle of the year
  }
  // British or American names, land and people together (AI, 2026-12-10, 13:02, at the author's request): the two
  // shares added month by month, so a text with a name of each kind counts on both
  for (const side of ["british", "american"]) {
    const together = [];
    for (let i = 0; i < merritt_data.months.length; i++) {
      together.push((merritt_data.month["land " + side][i] || 0) + (merritt_data.month["people " + side][i] || 0));
    }
    merritt_data.month["names " + side] = together;
  }
  draw_all_tugs();
  draw_all_names();   // (no names charts on the page since 13:02; kept so the earlier version can come back)
  draw_all_balances();
});

let merritt_resize_timer = null;
window.addEventListener("resize", () => {
  clearTimeout(merritt_resize_timer);
  merritt_resize_timer = setTimeout(() => {
    if (merritt_data !== null) {
      draw_all_tugs();
      draw_all_names();
      draw_all_balances();
    }
  }, 250);
});
