// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from the static charts of notebooks/05_merritt_terms.ipynb,
// at the author's request (exception "the final version" in AGENTS.md; spec in PLAN.md, "Merritt's charts in d3 on the site").
// Cleaned with AI (Claude Fable 5.2, Claude Code, 2026-12-10), at the author's request (PLAN.md, "Spec: code review and
// clean-up for the commit"): the chart types that are no longer on the page were removed; what is drawn did not change.
//
// The four charts of "The words": two pairs of words, and Merritt's British and American names for land and for people.
// Each one is a difference chart: two lines on a 3-month average, and the gap between them in the colour of the word used more.
// It uses the base of every chart from js/words.js, which loads first: the two side colours, the formats, base_height,
// base_margin, base_x, draw_grid, draw_base, show_tooltip and hide_tooltip.
//
// Data: site/data/merritt.json (notebooks/06_site_data.ipynb, section 8):
//   months   the 168 months of 1770-1783, as text ("1770-01", ...)
//   terms    the 26 names of Merritt, each with its group (1-5) and kind (land or people)
//   month    for each name, each side ("land british", "people american", ...) and each pair word ("pair: independence"),
//            the share of the month's blocks that contain it
//   (the file also holds the same series by year and Merritt's five groups one by one; the page no longer draws them)
// and site/data/quotes.json (section 9): for each word of the pairs, one text per month.


// ---------------------------------------------------------------------------
// 1. The data once it arrives
// ---------------------------------------------------------------------------

let merritt_data = null;    // site/data/merritt.json
let merritt_months = [];    // its months as JavaScript dates, so d3 can put them on a time axis
let quotes_data = null;     // site/data/quotes.json


// ---------------------------------------------------------------------------
// 2. The values: the 3-month average, the text of a month, the names of a side
// ---------------------------------------------------------------------------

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

// the text of the month for a word; if that month has none, the nearest month up to two months away
function quote_near(word, month_index) {
  if (quotes_data === null || quotes_data[word] === undefined) {
    return null;   // texts exist only for the words of the pairs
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

// the names of one side of Merritt's list, the most used first, for the hover of the land and people charts
// (kind: "land" or "people"; groups: [1, 2, 3] for the British names, [4, 5] for the American ones).
// "country" is left out, as in notebook 05; so are the names that never appear.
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


// ---------------------------------------------------------------------------
// 3. The difference chart (rewritten with AI, Claude Opus 5.5, Claude Code, 2026-12-10, at the author's request)
// ---------------------------------------------------------------------------
// Chosen by the author on 2026-12-10, 11:10, after a reader test of four versions in ai/explorations/06-pair-chart-test/:
// two lines, how much each word is used (share of the month's texts, 3-month average), and the gap between them in the
// colour of the word used more, the "balance" of Playfair's trade charts (1786).
// The gap is coloured with two clip paths, as in the D3 example "Difference chart" (Mike Bostock,
// https://observablehq.com/@d3/difference-chart, adapted): the area under the old line is kept only above the new
// line (the old word wins there), and the area above the old line only below the new line (the new word wins).
// The old word (the tie with Britain) is in the British colour, the new word (independence) in the American colour.
let clip_counter = 0;   // each chart needs its own clip names

// old_key and new_key: the series in merritt.json ("pair: united states" for a pair; "land british" for Merritt's sides)
function draw_difference(container_id, old_word, new_word, old_key, new_key) {
  const container = d3.select("#" + container_id);
  container.selectAll("*").remove();

  // 3.1 The values: each word by month, on the 3-month average
  const old_values = moving_average(merritt_data.month[old_key]);
  const new_values = moving_average(merritt_data.month[new_key]);

  // 3.2 Size and scales: the base of every chart. The words of the two sides are listed above the chart (index.html),
  // not at the right end of the lines, so the chart takes the whole width.
  const width = container.node().clientWidth;
  const height = base_height();
  const margin = base_margin(width);
  margin.right = 16;

  const svg = container.append("svg")
    .attr("viewBox", [0, 0, width, height])
    .attr("height", height);

  const x = base_x(width, margin);
  let highest = 0.0001;
  for (let i = 0; i < merritt_months.length; i++) {
    highest = Math.max(highest, old_values[i], new_values[i]);
  }
  const y = d3.scaleLinear()
    .domain([0, highest])
    .nice()
    .range([height - margin.bottom, margin.top]);

  // 3.3 The grid with its labels, the time axis and the Declaration
  draw_grid(svg, y, width, margin);
  draw_base(svg, x, width, height, margin);

  // 3.4 The gap between the two lines, in the colour of the word that wins.
  // d3.area turns the values into a filled shape between their line and a fixed height: here the top of the SVG (0),
  // for everything above a line, or its bottom (height), for everything below it.
  const area_above = d3.area()
    .curve(d3.curveMonotoneX)
    .x((value, i) => x(merritt_months[i]))
    .y0(0)
    .y1((value) => y(value));
  const area_below = d3.area()
    .curve(d3.curveMonotoneX)
    .x((value, i) => x(merritt_months[i]))
    .y0(height)
    .y1((value) => y(value));

  // a clip path keeps only the part of a shape that is inside another shape
  clip_counter = clip_counter + 1;
  const above_new = "above-new-" + clip_counter;
  const below_new = "below-new-" + clip_counter;
  const defs = svg.append("defs");
  defs.append("clipPath")
    .attr("id", above_new)
    .append("path")
    .attr("d", area_above(new_values));
  defs.append("clipPath")
    .attr("id", below_new)
    .append("path")
    .attr("d", area_below(new_values));

  // below the old line and above the new one: the old word wins
  svg.append("path")
    .attr("class", "gap")
    .attr("fill", old_word_colour)
    .attr("clip-path", "url(#" + above_new + ")")
    .attr("d", area_below(old_values));
  // above the old line and below the new one: the new word wins
  svg.append("path")
    .attr("class", "gap")
    .attr("fill", new_word_colour)
    .attr("clip-path", "url(#" + below_new + ")")
    .attr("d", area_above(old_values));

  // 3.5 The two lines on top
  const make_line = d3.line()
    .curve(d3.curveMonotoneX)
    .x((value, i) => x(merritt_months[i]))
    .y((value) => y(value));
  svg.append("path")
    .attr("class", "month-line")
    .attr("stroke", old_word_colour)
    .attr("d", make_line(old_values));
  svg.append("path")
    .attr("class", "month-line")
    .attr("stroke", new_word_colour)
    .attr("d", make_line(new_values));

  // 3.6 The land and people charts (data-kind in index.html) list the names of each side in the hover.
  // The list does not change with the month, so it is worked out once.
  const kind = container.node().dataset.kind;
  let side_names = "";
  if (kind !== undefined) {
    side_names = "<div class='tip-source'>British names: " + side_words(kind, [1, 2, 3]).join(", ") + "</div>" +
                 "<div class='tip-source'>American names: " + side_words(kind, [4, 5]).join(", ") + "</div>";
  }

  // 3.7 Hover: the two values of the month and, for the pairs, a text of that month with the word that wins
  const guide = svg.append("line")
    .attr("class", "guide")
    .attr("y1", margin.top)
    .attr("y2", height - margin.bottom)
    .style("opacity", 0);
  const dots = svg.append("g");

  // an invisible rectangle over the chart that listens to the mouse
  const hover_area = svg.append("rect")
    .attr("x", margin.left)
    .attr("y", margin.top)
    .attr("width", width - margin.left - margin.right)
    .attr("height", height - margin.top - margin.bottom)
    .attr("fill", "transparent")
    .on("mousemove", (event) => {
      const i = d3.bisectCenter(merritt_months, x.invert(d3.pointer(event)[0]));
      guide
        .attr("x1", x(merritt_months[i]))
        .attr("x2", x(merritt_months[i]))
        .style("opacity", 0.4);
      dots.selectAll("*").remove();
      dots.append("circle")
        .attr("cx", x(merritt_months[i]))
        .attr("cy", y(old_values[i]))
        .attr("r", 4)
        .attr("fill", old_word_colour);
      dots.append("circle")
        .attr("cx", x(merritt_months[i]))
        .attr("cy", y(new_values[i]))
        .attr("r", 4)
        .attr("fill", new_word_colour);

      let winner = new_word;
      let winner_colour = new_word_colour;
      if (old_values[i] > new_values[i]) {
        winner = old_word;
        winner_colour = old_word_colour;
      }
      let html = "<b>" + format_month(merritt_months[i]) + "</b>";
      html = html + "<div><i style='background:" + old_word_colour + "'></i>" + old_word + ": " + format_percent(old_values[i]) + " of the texts</div>";
      html = html + "<div><i style='background:" + new_word_colour + "'></i>" + new_word + ": " + format_percent(new_values[i]) + " of the texts</div>";
      html = html + side_names;
      const quote = quote_near(winner, i);
      if (old_values[i] + new_values[i] > 0 && quote !== null) {
        html = html + "<p class='tip-quote' style='border-color:" + winner_colour + "'>“" + quote.text + "”</p>";
        // ("machine-read, not checked" is said in the method section of the page, not here)
        html = html + "<div class='tip-source'>" + format_month(new Date(quote.date + "T00:00:00")) + " · " + quote.newspaper + "</div>";
      }
      show_tooltip(event, html);
    })
    .on("mouseleave", () => {
      guide.style("opacity", 0);
      dots.selectAll("*").remove();
      hide_tooltip();
    });

  // 3.8 The labels above the lines, and the hover area above everything (raise moves an element to the end of the SVG,
  // and what comes last is drawn on top)
  svg.selectAll(".grid-label, .event-name").raise();
  hover_area.raise();
}

// Every chart of the page with the class "tug-chart" (the name is from the tug-of-war chart it replaced)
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
// 4. Load the data, draw, and draw again when the window changes size
// ---------------------------------------------------------------------------

Promise.all([d3.json("data/merritt.json"), d3.json("data/quotes.json")]).then((loaded) => {
  merritt_data = loaded[0];
  quotes_data = loaded[1];
  merritt_months = [];
  for (const month of merritt_data.months) {
    merritt_months.push(new Date(month + "-01T00:00:00"));
  }
  draw_all_tugs();
});

// draw again in the colours of the other mode (AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode")
window.addEventListener("themechange", () => {
  if (merritt_data !== null) {
    draw_all_tugs();
  }
});

let merritt_resize_timer = null;
window.addEventListener("resize", () => {
  clearTimeout(merritt_resize_timer);
  merritt_resize_timer = setTimeout(() => {
    if (merritt_data !== null) {
      draw_all_tugs();
    }
  }, 250);
});
