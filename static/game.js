const board = document.getElementById("board");
const keyboard = document.getElementById("keyboard");
const messageEl = document.getElementById("message");
const rows = [...board.querySelectorAll(".row")];
const help = document.getElementById("help");

const RANK = { absent: 1, present: 2, correct: 3 };
const REDUCE = false;
const STEP = REDUCE ? 0 : 300;      // delay between tiles (ms)
// one message for each number of guesses, 1 to 6
const WIN_MESSAGES = [
  "Terrific!",
  "Outstanding!",
  "Remarkable!",
  "Keen thinking!",
  "Lovely!",
  "Eek!",
];

let gameId = null;
let row = 0;
let current = "";
let over = false;
let busy = false;
let grid = [];      // the colors of each guess this game

let words = [];
let day = null;
let daily = true;
try { daily = localStorage.getItem("tordle-mode") !== "practice"; } catch { }
const modeBtn = document.getElementById("mode-btn");
const showMode = () => {
  modeBtn.setAttribute("aria-pressed", String(daily));
  document.getElementById("new-game").hidden = daily;
};
showMode();

function loadDaily() {
  try { return JSON.parse(localStorage.getItem("tordle-daily")) || {}; } catch { return {}; }
}

let hard = false;
try { hard = localStorage.getItem("tordle-hard") === "1"; } catch { }
const hardBtn = document.getElementById("hard-btn");
const showHard = () => hardBtn.setAttribute("aria-pressed", String(hard));
showHard();

const hardHelp = document.getElementById("hard-help");
document.getElementById("hard-close").addEventListener("click", () => hardHelp.close());
hardHelp.addEventListener("click", (e) => { if (e.target === hardHelp) hardHelp.close(); });

const say = (text) => { messageEl.textContent = text; };

// show the result first, then "Come back tomorrow." (daily only)
function sayResult(text) {
  say(text);
  if (!daily) return;
  setTimeout(() => {
    if (daily && over && messageEl.textContent === text) say("Come back tomorrow.");
  }, 2500);
}

const tile = (r, c) => rows[r].children[c];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function renderCurrent() {
  for (let c = 0; c < 5; c++) {
    const t = tile(row, c);
    t.textContent = current[c] || "";
    t.classList.toggle("filled", Boolean(current[c]));
  }
}

function pop(t) {
  if (REDUCE) return;
  t.classList.add("pop");
  t.addEventListener("animationend", () => t.classList.remove("pop"), { once: true });
}

function shake() {
  const r = rows[row];
  r.classList.remove("shake");
  void r.offsetWidth;            // restart the animation
  r.classList.add("shake");
}

function updateKeys(result, word) {
  for (let c = 0; c < 5; c++) {
    const key = keyboard.querySelector(`[data-key="${word[c]}"]`);
    const old = ["absent", "present", "correct"].find((s) => key.classList.contains(s));
    if (!old || RANK[result[c]] > RANK[old]) {   // never downgrade a key's color
      key.classList.remove("absent", "present", "correct");
      key.classList.add(result[c]);
    }
  }
}

async function reveal(result, word, r) {
  for (let c = 0; c < 5; c++) {
    const t = tile(r, c);
    if (!REDUCE) {
      t.style.animationDelay = `${c * STEP}ms`;
      t.classList.add("flip");
    }
    // change color at the halfway point of this tile's flip
    setTimeout(() => t.classList.add(result[c]), REDUCE ? 0 : c * STEP + 250);
  }
  await sleep(REDUCE ? 0 : 4 * STEP + 520);
  for (let c = 0; c < 5; c++) {
    const t = tile(r, c);
    t.classList.remove("flip");
    t.style.animationDelay = "";
  }
  updateKeys(result, word);
}

function celebrate(r) {
  if (REDUCE) return;
  for (let c = 0; c < 5; c++) {
    const t = tile(r, c);
    t.style.animationDelay = `${c * 100}ms`;
    t.classList.add("win");
  }
}

async function newGame() {
  gameId = null;                 // ignore typing while loading
  const saved = daily ? loadDaily() : {};
  const res = await fetch("/api/new", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hard, daily, day: saved.day, guesses: saved.guesses, saved_hard: saved.hard }),
  });
  const data = await res.json();
  gameId = data.game_id;
  day = data.day;
  hard = data.hard;
  showHard();
  words = data.guesses;
  grid = data.results;
  current = "";
  over = data.status !== "playing";
  row = over ? grid.length - 1 : grid.length;

  rows.forEach((r) => [...r.children].forEach((t) => {
    t.textContent = "";
    t.className = "tile";
    t.style.animationDelay = "";
  }));
  keyboard.querySelectorAll("button").forEach((b) => b.classList.remove("correct", "present", "absent"));
  grid.forEach((result, r) => {
    result.forEach((state, c) => {
      tile(r, c).textContent = words[r][c];
      tile(r, c).classList.add("filled", state);
    });
    updateKeys(result, words[r]);
  });

  // if (data.status === "won") say("You got it! Come back tomorrow.");
  // else if (data.status === "lost") say(`The word was ${data.answer.toUpperCase()}. Come back tomorrow.`);
  // else say("");
  if (data.status === "won") sayResult(WIN_MESSAGES[grid.length - 1]);
  else if (data.status === "lost") sayResult(`The word was ${data.answer.toUpperCase()}.`);
  else say("");
}

async function submit() {
  if (current.length < 5) { say("Not enough letters."); shake(); return; }
  const word = current;
  const r = row;
  busy = true;
  try {
    const res = await fetch("/api/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, guess: word }),
    });
    const data = await res.json();

    if (!res.ok) {
      say(data.error || "Something went wrong.");
      shake();
      if (res.status === 404) await newGame();   // server forgot this game (it restarted)
      return;
    }

    await reveal(data.result, word, r);
    grid.push(data.result);

    words.push(word);
    if (daily) {
      try { localStorage.setItem("tordle-daily", JSON.stringify({ day, hard, guesses: words })); } catch { }
    }

    if (data.status === "won") {
      sayResult(WIN_MESSAGES[r]);
      over = true;
      celebrate(r);
    } else if (data.status === "lost") {
      sayResult(`Out of guesses. The word was ${data.answer.toUpperCase()}.`);
      over = true;
    } else {
      row += 1;
      current = "";
      say("");
    }
    if (over) {
      recordResult(data.status === "won", r);
      const finished = gameId;
      setTimeout(() => { if (gameId === finished && !help.open) showStats(); }, 1500);
    }
  } finally {
    busy = false;
  }
}

function press(key) {
  if (over || busy || !gameId) return;
  if (key === "enter") return submit();
  if (key === "back") { current = current.slice(0, -1); say(""); return renderCurrent(); }
  if (/^[a-z]$/.test(key) && current.length < 5) {
    current += key;
    renderCurrent();
    pop(tile(row, current.length - 1));
  }
}

keyboard.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) { press(b.dataset.key); b.blur(); }
});

document.getElementById("new-game").addEventListener("click", (e) => {
  e.currentTarget.blur();
  if (busy) return;               // don't reset while tiles are flipping
  newGame();
});

document.addEventListener("keydown", (e) => {
  if (help.open || statsDlg.open || hardHelp.open) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Enter") { e.preventDefault(); press("enter"); }
  else if (e.key === "Backspace") press("back");
  else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
});

// How to play pop-up
document.getElementById("help-btn").addEventListener("click", (e) => {
  e.currentTarget.blur();
  help.showModal();
});
document.getElementById("help-close").addEventListener("click", () => help.close());
help.addEventListener("click", (e) => { if (e.target === help) help.close(); });  // click outside
help.addEventListener("close", () => {
  try { localStorage.setItem("tordle-seen", "1"); } catch { }
});
try {
  if (!localStorage.getItem("tordle-seen")) help.showModal();
} catch {
  help.showModal();
}

hardBtn.addEventListener("click", async (e) => {
  e.currentTarget.blur();
  if (busy) return;
  if (grid.length > 0 && (!over || daily)) {
    say("Hard mode can only be changed before your first guess.");
    return;
  }
  hard = !hard;
  try { localStorage.setItem("tordle-hard", hard ? "1" : "0"); } catch { }
  showHard();
  await newGame();
  say(hard ? "Hard mode on: Reuse every hint you find." : "Hard mode off.");
  if (hard) hardHelp.showModal();
});

// Stats
const statsDlg = document.getElementById("stats");

// function loadStats() {
//   const empty = { played: 0, wins: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0] };
//   try {
//     return { ...empty, ...JSON.parse(localStorage.getItem("tordle-stats")) };
//   } catch {
//     return empty;
//   }
// }
// const stats = loadStats();

// function statsKey() {
//   return daily ? "tordle-stats" : "tordle-stats-practice";
// }

function statsKey() {
  return daily ? "tordle-stats-daily" : "tordle-stats-practice";
}

function loadStats() {
  const empty = { played: 0, wins: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0] };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(statsKey())) };
  } catch {
    return empty;
  }
}

function recordResult(won, r) {
  const stats = loadStats();
  stats.played += 1;
  if (won) {
    stats.wins += 1;
    stats.streak += 1;
    stats.best = Math.max(stats.best, stats.streak);
    stats.dist[r] += 1;
  } else {
    stats.streak = 0;
  }
  try { localStorage.setItem(statsKey(), JSON.stringify(stats)); } catch { }
}



function showStats() {
  const stats = loadStats();
  document.getElementById("stats-title").textContent = daily ? "Daily statistics" : "Practice statistics";
  const pct = stats.played ? Math.round((100 * stats.wins) / stats.played) : 0;
  const items = [["Played", stats.played], ["Win %", pct], ["Streak", stats.streak], ["Best", stats.best]];
  document.getElementById("stats-summary").innerHTML = items
    .map(([label, value]) => `<div><strong>${value}</strong><span>${label}</span></div>`)
    .join("");
  const max = Math.max(1, ...stats.dist);
  document.getElementById("stats-dist").innerHTML = stats.dist
    .map((n, i) => `<div class="dist-row"><span>${i + 1}</span><div class="bar" style="width:${Math.max(8, (90 * n) / max)}%">${n}</div></div>`)
    .join("");
  shareBtn.hidden = !over;
  shareBtn.textContent = "Share";
  if (!statsDlg.open) statsDlg.showModal();
}

document.getElementById("stats-btn").addEventListener("click", (e) => {
  e.currentTarget.blur();
  showStats();
});
document.getElementById("stats-close").addEventListener("click", () => statsDlg.close());
statsDlg.addEventListener("click", (e) => { if (e.target === statsDlg) statsDlg.close(); });

//light n dark mode
document.getElementById("theme-btn").addEventListener("click", (e) => {
  e.currentTarget.blur();
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  try { localStorage.setItem("tordle-theme", root.dataset.theme); } catch { }
});

// Share
const shareBtn = document.getElementById("share-btn");
const SQUARES = { correct: "🟩", present: "🟨", absent: "⬛" };

function shareText() {
  const won = grid[grid.length - 1].every((s) => s === "correct");
  const score = won ? grid.length : "X";
  const lines = grid.map((res) => res.map((s) => SQUARES[s]).join(""));
  const label = daily ? `#${day}` : "practice";
  return `Torkle ${label} ${score}/6${hard ? "*" : ""}\n${lines.join("\n")}`;
}

shareBtn.addEventListener("click", async () => {
  const text = shareText();
  try {
    await navigator.clipboard.writeText(text);
    shareBtn.textContent = "Copied!";
  } catch {
    prompt("Copy your result:", text);
  }
});

modeBtn.addEventListener("click", async (e) => {
  e.currentTarget.blur();
  if (busy) return;
  daily = !daily;
  try { localStorage.setItem("tordle-mode", daily ? "daily" : "practice"); } catch { }
  showMode();
  await newGame();
  if (!over) say(daily ? `Daily Torkle #${day}` : "Practice mode: Play as much as you like.");
});

newGame();