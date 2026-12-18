// Tric Trac spelregels (Nederlandse variant), los van het beeld. Gebruikt door het spel, de bot en de tests.
// Tric Trac spelregels (Nederlandse variant). Puur, zonder beeld.
// Speler 1 loopt 1 -> 24, speler 2 loopt 24 -> 1.
// Bord: board[1..24] = { owner: 0|1|2, count }.

const P1 = 1, P2 = 2;
const NAAM = { 1: 'Wit', 2: 'Zwart' };
const plek = (x) => (x === 'reserve' ? 'naast bord' : x === 'bar' ? 'bar' : x === 'off' ? 'uit' : 'vak ' + x);
const other = (p) => (p === P1 ? P2 : P1);

// opts.exact: variant 'precies uitspelen' (alleen met het precieze aantal ogen)
function newGame(opts = {}) {
  const board = [];
  for (let i = 0; i <= 25; i++) board.push({ owner: 0, count: 0 });
  return {
    board,
    reserve: { 1: 15, 2: 15 }, // naast het bord, nog in te brengen
    bar: { 1: 0, 2: 0 },
    off: { 1: 0, 2: 0 }, // uitgespeeld
    current: 0, // 0 = nog niet bepaald (startworp)
    stage: 'rolloff', // rolloff | roll | move | over
    rolloff: { 1: 0, 2: 0 },
    dice: [0, 0],
    queue: [],
    sequential: false, // dubbel / tric trac: reeks op volgorde
    reroll: false,
    doubleCount: 0,
    winner: 0,
    exact: !!opts.exact,
    log: [],
  };
}

const clone = (s) => JSON.parse(JSON.stringify(s));
const dir = (p) => (p === P1 ? 1 : -1);
// Inbrengpunt voor dobbelwaarde d
const entryPoint = (p, d) => (p === P1 ? d : 25 - d);
// Afstand tot uitspelen
const distOff = (p, pt) => (p === P1 ? 25 - pt : pt);
const inHome = (p, pt) => (p === P1 ? pt >= 19 : pt <= 6);
const inEntry = (p, pt) => (p === P1 ? pt <= 6 : pt >= 19);
// Eigen regel: zolang je nog een schijf in je beginvak hebt, is je thuisvak dicht
function entryBusy(s, p) {
  for (let i = 1; i <= 24; i++) { const c = s.board[i]; if (c.owner === p && c.count > 0 && inEntry(p, i)) return true; }
  return false;
}

function allHome(s, p) {
  if (s.reserve[p] > 0 || s.bar[p] > 0) return false;
  for (let i = 1; i <= 24; i++) {
    const c = s.board[i];
    if (c.owner === p && c.count > 0 && !inHome(p, i)) return false;
  }
  return true;
}

// Fase per speler: 1 inbrengen, 2 lopen, 3 uitspelen
function playerPhase(s, p) {
  if (s.reserve[p] > 0) return 1;
  return allHome(s, p) ? 3 : 2;
}

function canLand(s, p, pt) {
  const c = s.board[pt];
  return !(c.owner === other(p) && c.count >= 2);
}

// Alle zetten voor speler p met dobbelwaarde d.
// Een zet: { from, to, die }  from: 'reserve' | 'bar' | 1..24 ; to: 1..24 | 'off'
function movesForDie(s, p, d) {
  const res = [];
  if (s.bar[p] > 0) {
    const to = entryPoint(p, d);
    if (canLand(s, p, to)) res.push({ from: 'bar', to, die: d });
    return res;
  }
  if (s.reserve[p] > 0) {
    const to = entryPoint(p, d);
    if (canLand(s, p, to)) res.push({ from: 'reserve', to, die: d });
    return res;
  }
  const home = allHome(s, p), homeShut = entryBusy(s, p);
  let farthest = 0, farthestPt = 0;
  if (home) {
    for (let i = 1; i <= 24; i++) {
      const c = s.board[i];
      if (c.owner === p && c.count > 0 && distOff(p, i) > farthest) {
        farthest = distOff(p, i); farthestPt = i;
      }
    }
  }
  for (let i = 1; i <= 24; i++) {
    const c = s.board[i];
    if (c.owner !== p || c.count === 0) continue;
    // Een schijf in de thuiszone staat vast: alleen uitspelen, niet meer lopen
    if (inHome(p, i)) {
      if (home) {
        const dist = distOff(p, i);
        if (dist === d || (!s.exact && d > farthest && i === farthestPt)) res.push({ from: i, to: 'off', die: d });
      }
      continue;
    }
    const to = i + dir(p) * d;
    if (to >= 1 && to <= 24) {
      if (canLand(s, p, to) && !(homeShut && inHome(p, to))) res.push({ from: i, to, die: d });
    } else if (home) {
      const dist = distOff(p, i);
      if (dist === d || (!s.exact && d > farthest && i === farthestPt)) {
        res.push({ from: i, to: 'off', die: d });
      }
    }
  }
  return res;
}

function applyRaw(s, p, m) {
  if (m.from === 'bar') s.bar[p]--;
  else if (m.from === 'reserve') s.reserve[p]--;
  else {
    const c = s.board[m.from];
    c.count--; if (c.count === 0) c.owner = 0;
  }
  let hit = false;
  if (m.to === 'off') s.off[p]++;
  else {
    const t = s.board[m.to];
    if (t.owner === other(p) && t.count === 1) {
      t.count = 0; t.owner = 0; s.bar[other(p)]++; hit = true;
    }
    t.owner = p; t.count++;
  }
  return hit;
}

// Hoeveel stenen van een gewone worp maximaal speelbaar zijn
function maxUsable(s, p, dice) {
  if (dice.length === 0) return 0;
  let best = 0;
  for (let k = 0; k < dice.length; k++) {
    const rest = dice.filter((_, j) => j !== k);
    for (const m of movesForDie(s, p, dice[k])) {
      const t = clone(s); applyRaw(t, p, m);
      best = Math.max(best, 1 + maxUsable(t, p, rest));
      if (best === dice.length) return best;
    }
  }
  return best;
}

// Zetten die nu gespeeld mogen worden
function legalMoves(s) {
  if (s.stage !== 'move') return [];
  const p = s.current;
  if (s.sequential) return movesForDie(s, p, s.queue[0]);
  const need = maxUsable(s, p, s.queue);
  if (need === 0) return [];
  const out = [];
  const seen = new Set();
  for (let k = 0; k < s.queue.length; k++) {
    const d = s.queue[k];
    if (seen.has(d)) continue; seen.add(d);
    const rest = s.queue.filter((_, j) => j !== k);
    for (const m of movesForDie(s, p, d)) {
      const t = clone(s); applyRaw(t, p, m);
      if (1 + maxUsable(t, p, rest) === need) out.push(m);
    }
  }
  return out;
}

function endTurnOrReroll(s, forfeit) {
  s.queue = [];
  if (!forfeit && s.reroll) {
    s.stage = 'roll';
    s.log.push(`${NAAM[s.current]} mag opnieuw gooien.`);
  } else {
    s.current = other(s.current);
    s.doubleCount = 0;
    s.stage = 'roll';
    s.log.push(`Beurt naar ${NAAM[s.current]}.`);
  }
  s.reroll = false; s.sequential = false;
}

function checkStuck(s) {
  if (s.stage !== 'move') return;
  if (s.queue.length === 0) return endTurnOrReroll(s, false);
  if (legalMoves(s).length === 0) {
    if (s.sequential) {
      s.log.push(`${NAAM[s.current]} kan ${s.queue[0]} niet zetten: rest van de beurt vervalt.`);
      return endTurnOrReroll(s, true);
    }
    s.log.push(`${NAAM[s.current]} kan niet verder zetten.`);
    endTurnOrReroll(s, false);
  }
}

// Startworp: elke speler gooit een steen. rng() geeft 1..6.
function rollOff(s0, v1, v2) {
  const s = clone(s0);
  s.rolloff = { 1: v1, 2: v2 };
  if (v1 === v2) { s.log.push(`Startworp gelijk (${v1}): opnieuw.`); return s; }
  s.current = v1 > v2 ? P1 : P2;
  s.stage = 'roll';
  s.log.push(`Startworp ${v1} tegen ${v2}: ${NAAM[s.current]} begint.`);
  return s;
}

function roll(s0, d1, d2) {
  const s = clone(s0);
  if (s.stage !== 'roll') throw new Error('Nu niet gooien');
  s.dice = [d1, d2];
  const isDouble = d1 === d2;
  const isTricTrac = (d1 === 1 && d2 === 2) || (d1 === 2 && d2 === 1);
  if (isDouble || isTricTrac) {
    s.doubleCount++;
    if (s.doubleCount > 3) {
      s.log.push(`${NAAM[s.current]} gooit een 4e dubbel: beurt voorbij.`);
      s.stage = 'move';
      endTurnOrReroll(s, true);
      return s;
    }
    s.queue = isTricTrac ? [1, 1, 2, 2, 5, 5, 6, 6] : [d1, d1, 7 - d1, 7 - d1];
    // de 3e dubbel op rij (Tric Trac telt mee) speel je nog, daarna is de beurt voorbij
    s.sequential = true; s.reroll = s.doubleCount < 3;
    s.log.push(`${NAAM[s.current]} gooit ${d1}+${d2}${isTricTrac ? ' (Tric Trac!)' : ' (dubbel)'}: ${s.queue.join(', ')}.`);
  } else {
    // Laagste worp eerst, daarna de hoogste
    s.queue = [Math.min(d1, d2), Math.max(d1, d2)];
    s.sequential = true; s.reroll = false;
    s.log.push(`${NAAM[s.current]} gooit ${d1}+${d2}.`);
  }
  s.stage = 'move';
  checkStuck(s);
  return s;
}

const same = (a, b) => a.from === b.from && a.to === b.to && a.die === b.die;

function play(s0, m) {
  const s = clone(s0);
  const legal = legalMoves(s);
  if (!legal.some((x) => same(x, m))) throw new Error('Ongeldige zet');
  const p = s.current;
  const hit = applyRaw(s, p, m);
  const idx = s.sequential ? 0 : s.queue.indexOf(m.die);
  s.queue.splice(idx, 1);
  s.log.push(`${NAAM[p]}: ${plek(m.from)} naar ${plek(m.to)}${hit ? ' (geslagen!)' : ''}`);
  if (s.off[p] === 15) {
    s.winner = p; s.stage = 'over'; s.queue = [];
    s.log.push(`${NAAM[p]} wint!`);
    return s;
  }
  checkStuck(s);
  return s;
}

const rollDie = () => 1 + Math.floor(Math.random() * 6);

export { P1, P2, NAAM, plek, other, newGame, clone, dir, entryPoint, distOff, inHome, inEntry, entryBusy, allHome, playerPhase, canLand, movesForDie, applyRaw, maxUsable, legalMoves, endTurnOrReroll, checkStuck, rollOff, roll, same, play, rollDie };
