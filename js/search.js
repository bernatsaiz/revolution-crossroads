// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from ai/explorations/02-term-curves/main.js (step 5),
// at the author's request. The search: the share of the month's texts for any word, drawn with draw_chart (js/words.js).
// Its data (site/data/search.json, 6.5 MB) is loaded only when the reader comes near the search.


// ---------------------------------------------------------------------------
// 1. The boxes of the page and the words searched
// ---------------------------------------------------------------------------

// one colour for each searched word: the first in the colour of the text (a single word is not one side or the other),
// the next ones distinct, never the two side colours of the pairs (changed with AI, Claude Opus 5.5, 2026-12-10, at the author's request)
// (changed with AI, Claude Opus 5.5, 2026-12-10, PLAN.md point 8: the colours are the CSS variables --search-1 ... --search-6)
const search_colours = [];
for (let n = 1; n <= 6; n++) {
  search_colours.push(css_colour("--search-" + n));
}

let search_data = null;                // for each word, the number of blocks of each month that contain it
let all_words = [];                    // the searchable words, most frequent first
let searched_words = ["independence"]; // a first word, so the chart is not empty

const search_form = document.getElementById("search-form");
const search_input = document.getElementById("search-input");
const search_button = search_form.querySelector("button");
const suggestions = document.getElementById("suggestions");
const chips = document.getElementById("chips");
const search_message = document.getElementById("search-message");


// ---------------------------------------------------------------------------
// 2. Typing and searching
// ---------------------------------------------------------------------------

// 2.1 While typing: up to 12 suggestions that start with the letters typed
search_input.addEventListener("input", () => {
  const typed = search_input.value.trim().toLowerCase();
  suggestions.innerHTML = "";
  if (typed.length < 2) {
    return;
  }
  let found = 0;
  for (const word of all_words) {
    if (word.startsWith(typed)) {
      const option = document.createElement("option");
      option.value = word;
      suggestions.appendChild(option);
      found = found + 1;
      if (found === 12) {
        break;
      }
    }
  }
});

// 2.2 On Enter (or the button): check the word, then add it to the chart
search_form.addEventListener("submit", (event) => {
  event.preventDefault();   // a form would reload the page otherwise
  const word = search_input.value.trim().toLowerCase();
  search_message.textContent = "";

  if (word === "") {
    return;
  } else if (word.includes(" ")) {
    search_message.textContent = "One word at a time: phrases are not searchable yet";
  } else if (search_data[word] === undefined) {
    search_message.textContent = "“" + word + "” appears in fewer than 50 texts of 1770–1783, or not at all";
  } else if (searched_words.includes(word)) {
    search_message.textContent = "“" + word + "” is already on the chart";
  } else if (searched_words.length >= search_colours.length) {
    search_message.textContent = "At most " + search_colours.length + " words: remove one first";
  } else {
    searched_words.push(word);
    search_input.value = "";
    suggestions.innerHTML = "";
    draw_search();
  }
});

// 2.3 Draw the searched words: one button per word (a click removes it) and their chart
function draw_search() {
  chips.innerHTML = "";
  const search_lines = [];

  for (let i = 0; i < searched_words.length; i++) {
    const word = searched_words[i];
    const colour = search_colours[i];

    // the share of each month = blocks with the word / all the blocks of that month
    const counts = search_data[word];
    const shares = [];
    for (let month = 0; month < counts.length; month++) {
      shares.push(counts[month] / words_data.blocks_per_month[month]);
    }
    search_lines.push({ name: word, colour: colour, values: shares, counts: counts });

    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.style.color = colour;
    chip.title = "Remove " + word;
    chip.innerHTML = word + " <span aria-hidden='true'>×</span>";
    chip.addEventListener("click", () => {
      // keep every word except this one
      const kept = [];
      for (const other of searched_words) {
        if (other !== word) {
          kept.push(other);
        }
      }
      searched_words = kept;
      draw_search();
    });
    chips.appendChild(chip);
  }

  draw_chart("chart-search", search_lines, {});
}


// ---------------------------------------------------------------------------
// 3. Load the data when the search is less than two screens away
// ---------------------------------------------------------------------------

// An IntersectionObserver tells us when an element comes within a distance of the screen (here, 200% of its height)
const search_loader = new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) {
    return;
  }
  search_loader.disconnect();   // only once
  Promise.all([words_ready, d3.json("data/search.json")]).then((results) => {
    search_data = results[1];
    all_words = Object.keys(search_data);
    search_input.disabled = false;
    search_button.disabled = false;
    draw_search();
  });
}, { rootMargin: "200% 0px" });
search_loader.observe(document.getElementById("search"));

let search_resize_timer = null;
window.addEventListener("resize", () => {
  clearTimeout(search_resize_timer);
  search_resize_timer = setTimeout(() => {
    if (search_data !== null) {
      draw_search();
    }
  }, 250);
});
