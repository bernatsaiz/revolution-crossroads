// Written with AI (Claude Opus 5.5, Claude Code, 2026-12-09), from ai/explorations/02-term-curves/main.js (step 5),
// at the author's request. The search: the share of the month's texts for any word, drawn with draw_chart (js/words.js).
// Its data is one file for each first letter (site/data/search/a.json ... z.json, made by notebook 06). The page asks for
// the file of a letter only when a word that starts with it is shown or typed: the first one when the reader comes near.
// (Changed with AI, Claude Fable 5.2, Claude Code, 2026-12-10, at the author's request; PLAN.md, "Spec: performance, three
// more points". It was one file with every word, search.json (6.5 MB), that every reader who came near downloaded whole.)


// ---------------------------------------------------------------------------
// 1. The boxes of the page and the words searched
// ---------------------------------------------------------------------------

// one colour for each searched word: the first in the colour of the text (a single word is not one side or the other),
// the next ones distinct, never the two side colours of the pairs (changed with AI, Claude Opus 5.5, 2026-12-10, at the author's request)
// (changed with AI, Claude Opus 5.5, 2026-12-10, PLAN.md point 8: the colours are the CSS variables --search-1 ... --search-6)
// (changed with AI, Claude Opus 5.5, 2026-12-11, PLAN.md "Spec: light mode": read again when the mode changes, section 4)
const search_colours = [];
function read_search_colours() {
  search_colours.length = 0;   // empty the list, and fill it again
  for (let n = 1; n <= 6; n++) {
    search_colours.push(css_colour("--search-" + n));
  }
}
read_search_colours();

let search_data = null;                // for each word that has arrived, the number of blocks of each month that contain it
                                       // (null until the file of the first word is here)
const words_of_letter = {};            // for each letter that has arrived: its words, most frequent first (for the suggestions)
const letter_files = {};               // for each letter asked for: the promise of its file, so no file is asked for twice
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

// 2.1 The file of a letter. It is asked for once; the answer is a promise that is done when the words of that letter
// are in search_data (or when the file could not be loaded: then the letter is forgotten, and asked for again the next time).
// (AI, Claude Fable 5.2, 2026-12-10, PLAN.md "Spec: performance, three more points": sections 2.1 to 2.3 and section 3)
function has_file(letter) {
  return letter >= "a" && letter <= "z";   // the words of the corpus are made of these letters only (notebook 06)
}

function load_letter(letter) {
  if (!has_file(letter)) {
    return Promise.resolve();   // no file to wait for
  }
  if (letter_files[letter] === undefined) {
    letter_files[letter] = d3.json("data/search/" + letter + ".json").then((loaded) => {
      if (search_data === null) {
        search_data = {};
      }
      for (const word in loaded) {
        search_data[word] = loaded[word];
      }
      words_of_letter[letter] = Object.keys(loaded);
    }).catch(() => {
      letter_files[letter] = undefined;
    });
  }
  return letter_files[letter];
}

// 2.2 While typing: up to 12 suggestions that start with the letters typed
function show_suggestions() {
  const typed = search_input.value.trim().toLowerCase();
  suggestions.innerHTML = "";
  if (typed.length < 2) {
    return;
  }
  const words = words_of_letter[typed[0]];
  if (words === undefined) {
    return;   // the file of this letter is not here (yet)
  }
  let found = 0;
  for (const word of words) {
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
}

search_input.addEventListener("input", () => {
  show_suggestions();
  // the file of the first letter is asked for as soon as that letter is typed, so it is usually here by the second letter;
  // the suggestions are shown again when it arrives
  const typed = search_input.value.trim().toLowerCase();
  if (typed.length > 0 && has_file(typed[0]) && words_of_letter[typed[0]] === undefined) {
    load_letter(typed[0]).then(show_suggestions);
  }
});

// 2.3 On Enter (or the button): check the word, then add it to the chart
search_form.addEventListener("submit", (event) => {
  event.preventDefault();   // a form would reload the page otherwise
  const word = search_input.value.trim().toLowerCase();
  search_message.textContent = "";

  if (word === "") {
    return;
  }
  if (word.includes(" ")) {
    search_message.textContent = "One word at a time: phrases are not searchable yet";
    return;
  }
  // the rest is checked when the file of its first letter is here (it usually is: it was asked for while typing)
  load_letter(word[0]).then(() => {
    add_word(word);
  });
});

function add_word(word) {
  const words = words_of_letter[word[0]];   // the searchable words with the same first letter (undefined: no file, or not loaded)
  if (has_file(word[0]) && words === undefined) {
    search_message.textContent = "The words could not be loaded: try again";
  } else if (words === undefined || !words.includes(word)) {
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
}

// 2.4 Draw the searched words: one button per word (a click removes it) and their chart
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

  draw_chart("chart-search", search_lines);
}


// ---------------------------------------------------------------------------
// 3. Load the file of the first word when the search is less than two screens away
// ---------------------------------------------------------------------------

// An IntersectionObserver tells us when an element comes within a distance of the screen (here, 200% of its height)
const search_loader = new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) {
    return;
  }
  search_loader.disconnect();   // only once
  // the months (words.json) and the file of the first word on the chart ("independence": i.json)
  Promise.all([words_ready, load_letter(searched_words[0][0])]).then(() => {
    if (search_data === null) {
      return;   // the file could not be loaded: the search stays closed
    }
    search_input.disabled = false;
    search_button.disabled = false;
    draw_search();
  });
}, { rootMargin: "200% 0px" });
search_loader.observe(document.getElementById("search"));

// the light / dark mode changed: the colours of the words, and the chart again (AI, Claude Opus 5.5, 2026-12-11)
window.addEventListener("themechange", () => {
  read_search_colours();
  if (search_data !== null) {
    draw_search();
  }
});

let search_resize_timer = null;
window.addEventListener("resize", () => {
  clearTimeout(search_resize_timer);
  search_resize_timer = setTimeout(() => {
    if (search_data !== null) {
      draw_search();
    }
  }, 250);
});
