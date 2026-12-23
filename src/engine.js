// ---- Board engine -------------------------------------------------------
// A board is { lang, w, h, grid }: w*h lowercase letters, row by row, with "" for a
// blocked square. Every run of three or more squares, across or down, is a word.
const MIN_SIDE = 4, MAX_SIDE = 10, MAX_WORD = 7;
const isVowel = c => c !== "" && "aeiou".includes(c);
const wordMask = w => [...w].reduce((m, ch, i) => isVowel(ch) ? m | 1 << i : m, 0);
const lexicons = {};
function lexicon(lang) {
  if (lexicons[lang]) return lexicons[lang];
  const { common, extra } = WORDS[lang], COMMON = {}, MASKED = {}, TRIE = {};
  for (let n = 3; n <= MAX_WORD; n++) {
    const chunk = s => s.match(new RegExp(`.{${n}}`, "g"));
    COMMON[n] = new Set(chunk(common[n]));
    MASKED[n] = [...COMMON[n], ...chunk(extra[n])].map(w => [w, wordMask(w)]);
    // prefix -> { next letter: how many common words continue that way }
    const t = TRIE[n] = new Map();
    for (const w of COMMON[n]) for (let i = 0; i < n; i++) {
      const p = w.slice(0, i);
      if (!t.has(p)) t.set(p, {});
      t.get(p)[w[i]] = (t.get(p)[w[i]] || 0) + 1;
    }
  }
  return lexicons[lang] = { COMMON, MASKED, TRIE };
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Runs of open squares, across then down.
function runsOf(blocked, w, h) {
  const runs = [];
  for (const down of [false, true]) for (let a = 0; a < (down ? w : h); a++) {
    let run = [];
    for (let b = 0, len = down ? h : w; b <= len; b++) {
      const i = down ? b * w + a : a * w + b;
      if (b < len && !blocked[i]) run.push(i);
      else { if (run.length) runs.push(run); run = []; }
    }
  }
  return runs;
}
const shapes = new Map();
function shapeOf({ w, h, grid }) {
  const id = w + ":" + grid.map(c => c ? 1 : 0).join("");
  if (shapes.has(id)) return shapes.get(id);
  const cells = grid.map((c, i) => i).filter(i => grid[i]);
  const slots = runsOf(grid.map(c => !c), w, h).filter(r => r.length > 2);
  const at = grid.map(() => []); // the words through each square
  slots.forEach((s, n) => s.forEach(i => at[i].push(n)));
  const near = grid.map((_, i) => cells.filter(j => j !== i &&
    Math.abs(Math.floor(i / w) - Math.floor(j / w)) <= 1 && Math.abs(i % w - j % w) <= 1));
  const s = { cells, slots, at, near };
  if (shapes.size > 50) shapes.clear();
  shapes.set(id, s);
  return s;
}
const countAt = (b, i) => shapeOf(b).near[i].filter(j => isVowel(b.grid[j])).length;

// A random, half-turn symmetric crossword layout: no two-square runs, no word
// over the limit, every square in at least one word, all squares connected.
function randomLayout(w, h) {
  const n = w * h, share = 0.06 + Math.random() * 0.12 + Math.max(0, n - 25) / 75 * 0.08;
  for (;;) {
    const blocked = Array(n).fill(false);
    const legal = () => {
      const covered = new Set();
      for (const r of runsOf(blocked, w, h)) {
        if (r.length === 2) return false;
        if (r.length > 2) r.forEach(i => covered.add(i));
      }
      return blocked.every((b, i) => b || covered.has(i));
    };
    for (let pass = 0; pass < 2; pass++) for (const i of shuffle([...Array(n).keys()])) {
      const tooLong = runsOf(blocked, w, h).some(r => r.length > MAX_WORD);
      if (!tooLong && blocked.filter(Boolean).length >= share * n) break;
      if (blocked[i]) continue;
      blocked[i] = blocked[n - 1 - i] = true;
      if (!legal()) blocked[i] = blocked[n - 1 - i] = false;
    }
    if (runsOf(blocked, w, h).some(r => r.length > MAX_WORD)) continue;
    const seen = new Set(), todo = [blocked.indexOf(false)];
    while (todo.length) {
      const i = todo.pop();
      if (seen.has(i) || blocked[i]) continue;
      seen.add(i);
      if (i % w) todo.push(i - 1);
      if (i % w < w - 1) todo.push(i + 1);
      if (i >= w) todo.push(i - w);
      if (i + w < n) todo.push(i + w);
    }
    if (seen.size === blocked.filter(b => !b).length) return blocked;
  }
}

function randomBoard(lang, w, h) {
  const { TRIE } = lexicon(lang);
  for (;;) {
    const grid = randomLayout(w, h).map(b => b ? "" : "?");
    const { cells, slots, at } = shapeOf({ w, h, grid }), pre = slots.map(() => "");
    let budget = 60 * cells.length;
    const fill = n => {
      if (n === cells.length) return new Set(pre).size === pre.length;
      if (--budget < 0) return false;
      const i = cells[n], opts = at[i].map(s => TRIE[slots[s].length].get(pre[s]));
      // Weighted shuffle, so common continuations are tried more often.
      const letters = Object.keys(opts[0]).filter(ch => opts.every(o => o[ch]))
        .map(ch => [Math.random() ** (1 / Math.min(...opts.map(o => o[ch]))), ch]).sort((a, b) => b[0] - a[0]);
      for (const [, ch] of letters) {
        grid[i] = ch;
        for (const s of at[i]) pre[s] += ch;
        if (fill(n + 1)) return true;
        for (const s of at[i]) pre[s] = pre[s].slice(0, -1);
        if (budget < 0) return false;
      }
      return false;
    };
    if (fill(0)) return { lang, w, h, grid };
  }
}

// Given the opened squares, returns unopened squares that must be consonants.
// It narrows each word and each number in turn until nothing changes, then
// tries "suppose this square were a vowel" and keeps the squares where that
// contradicts something. Everything returned is certain; useWords says whether
// the word list may be used as well as the numbers.
function provablySafe(board, opened, useWords) {
  const { MASKED } = lexicon(board.lang), { grid } = board, { cells, slots, near } = shapeOf(board);
  const open = new Set(opened), clues = [...open].map(i => [near[i], countAt(board, i)]);
  const words = !useWords ? [] : slots.map(sc => {
    const known = sc.map((i, k) => [i, k]).filter(([i]) => open.has(i)), masks = new Set();
    for (const [w, m] of MASKED[sc.length]) if (!masks.has(m) && known.every(([i, k]) => w[k] === grid[i])) masks.add(m);
    return [sc, [...masks]];
  });
  // state: 0 unknown, 1 vowel, 2 consonant. Returns false on a contradiction.
  const settle = st => {
    for (let changed = true; changed;) {
      changed = false;
      for (const [ns, need] of clues) {
        let v = 0, u = 0;
        for (const j of ns) st[j] === 1 ? v++ : st[j] === 0 && u++;
        if (v > need || v + u < need) return false;
        if (u && (v === need || v + u === need)) {
          for (const j of ns) if (!st[j]) st[j] = v === need ? 2 : 1;
          changed = true;
        }
      }
      for (const [sc, masks] of words) {
        let yes = 0, no = 0, any = 0, every = -1;
        for (let k = 0; k < sc.length; k++) st[sc[k]] === 1 ? yes |= 1 << k : st[sc[k]] === 2 && (no |= 1 << k);
        for (const m of masks) if (!(m & no) && (m & yes) === yes) { any |= m; every &= m; }
        if (every === -1) return false;
        for (let k = 0; k < sc.length; k++) if (!st[sc[k]]) {
          if (every >> k & 1) { st[sc[k]] = 1; changed = true; }
          else if (!(any >> k & 1)) { st[sc[k]] = 2; changed = true; }
        }
      }
    }
    return true;
  };
  const st = new Uint8Array(grid.length);
  for (const i of open) st[i] = 2;
  settle(st);
  for (let changed = true; changed;) {
    changed = false;
    for (const i of cells) for (const guess of [1, 2]) if (!st[i]) {
      const trial = st.slice();
      trial[i] = guess;
      if (!settle(trial)) { st[i] = 3 - guess; settle(st); changed = true; }
    }
  }
  return cells.filter(i => st[i] === 2 && !open.has(i));
}

// perWord: every word starts with an open consonant. extra: how many more
// squares may start open, as a share of the board, to make it provable.
// words: whether the proof may use word knowledge as well as the numbers.
// cap: the largest share of consonants that may start open.
const LEVELS = {
  easy: { perWord: true, extra: 0.18, words: false, cap: 0.7 },
  normal: { perWord: true, extra: 0.05, words: true, cap: 0.6 },
  hard: { perWord: false, extra: 0.1, words: true, cap: 0.6 },
};
function makeBoard(level, lang, w, h) {
  const { perWord, extra, words, cap } = LEVELS[level];
  for (;;) {
    const board = randomBoard(lang, w, h), { cells, slots } = shapeOf(board);
    const cons = cells.filter(i => !isVowel(board.grid[i])), spareMax = Math.ceil(extra * cells.length);
    for (let t = 0; t < 3; t++) {
      const start = new Set();
      if (perWord) for (const sc of shuffle(slots.slice())) {
        const safe = sc.filter(i => cons.includes(i));
        if (safe.length && !safe.some(i => start.has(i))) start.add(pick(safe));
      }
      else start.add(pick(cons));
      // Play it out; whenever logic runs dry, open one more square at the start.
      const opened = new Set(start);
      let spare = spareMax;
      while (opened.size < cons.length) {
        const safe = provablySafe(board, opened, words);
        if (safe.length) { safe.forEach(i => opened.add(i)); continue; }
        if (!spare--) break;
        // Without word knowledge progress is slower, so compare a few squares
        // and open the one that unlocks the most.
        const options = shuffle(cons.filter(j => !opened.has(j))).slice(0, words ? 1 : 5);
        const gain = i => options.length < 2 ? 0 : provablySafe(board, [...opened, i], words).length;
        const i = options.map(o => [gain(o), o]).sort((a, b) => b[0] - a[0])[0][1];
        start.add(i); opened.add(i);
      }
      if (opened.size === cons.length && start.size <= cons.length * cap) return { ...board, starters: [...start] };
    }
  }
}
