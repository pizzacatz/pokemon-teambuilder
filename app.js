'use strict';
/* Team Builder — vanilla JS, no deps. Data: data/data.json (scripts/build_data.py). */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toid = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const SLAB = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
const TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
const CATN = { p: 'Physical', s: 'Special', t: 'Status' };
const SP_MAX = 32, SP_TOTAL = 66;

let D, SP = {}, MV = {}, IT = {}, AB = {}, AL = {};
let team = [null, null, null, null, null, null];
let sel = 0, tab = 'pokemon', moveTarget = 0;
const view = {
  pokemon: { sort: 'name', group: 'none', types: new Set(), q: '', megas: true, hideTeam: false },
  moves: { sort: 'usage', group: 'none', types: new Set(), q: '', cat: '' },
  items: { sort: 'usage', group: 'none', q: '', stones: false },
};

/* ---------- data helpers ---------- */
const cell = e => (!e || e.sp < 0) ? '' : `--x:${e.sp % D.cols};--y:${Math.floor(e.sp / D.cols)}`;
const sprStyle = cell, icoStyle = cell;
const megaOf = slot => {
  if (!slot || !slot.item) return null;
  const it = IT[slot.item];
  if (!it || it.cat !== 'Mega Stone') return null;
  return D.species.find(s => s.base === slot.s && s.stone === it.i) || null;
};
const shown = slot => megaOf(slot) || SP[slot.s];           // entry for sprite/types/stats
const usageOf = slot => { const m = megaOf(slot); return (m && m.um) ? m : SP[slot.s]; };
const alignMult = (nat, i) => { const a = AL[nat]; if (!a || i === 0) return 1; return a[1] === STATS[i] ? 1.1 : a[2] === STATS[i] ? 0.9 : 1; };
const statVal = (bs, sp, nat, i) => i === 0 ? bs[0] + 75 + sp[0] : Math.floor((bs[i] + 20 + sp[i]) * alignMult(nat, i));
const IC = {"up": "M12 19V5M6 11l6-6 6 6", "down": "M12 5v14M18 13l-6 6-6-6", "warn": "M12 4l9 16H3zM12 10v4M12 17v.5", "chev": "M6 9l6 6 6-6", "x": "M6 6l12 12M18 6L6 18"};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const tb = t => `<span class="tbadge t-${t}">${t}</span>`;
const spTotal = sp => sp.reduce((a, b) => a + b, 0);

function parseSpread(str) {
  const [nat, nums] = str.split(':');
  return { nat, sp: nums.split('/').map(Number) };
}

function newSlot(entry) {
  const base = entry.base ? SP[entry.base] : entry;
  const slot = { s: base.id, item: null, ab: null, sp: [0, 0, 0, 0, 0, 0], nat: 'Serious', moves: [null, null, null, null] };
  const u = entry.um ? entry : base;
  const abil = base.ab.map(i => D.abilities[i].id);
  slot.ab = (u.ua || []).map(([i]) => D.abilities[i].id).find(a => abil.includes(a)) || abil[0] || null;
  if (entry.base) slot.item = D.items[entry.stone].id;
  else {
    const held = new Set(team.filter((t, i) => t && i !== sel).map(t => t.item));
    // top item not in Champions -> leave blank; otherwise the most-used item nobody else holds
    const first = u.di === -1 ? null : (u.ui || []).map(([i]) => D.items[i]).find(it => !held.has(it.id) && (it.cat !== 'Mega Stone' || stoneFits(it, base.id)));
    slot.item = first ? first.id : null;
  }
  if (u.us && u.us.length) { const p = parseSpread(u.us[0][0]); if (AL[p.nat]) slot.nat = p.nat; slot.sp = p.sp; }
  // top-4 moves as used; ones not available in Champions stay blank (-1)
  (u.dm || []).forEach((m, i) => { slot.moves[i] = m >= 0 ? D.moves[m].id : null; });
  return slot;
}
const stoneFits = (it, baseId) => D.species.some(s => s.base === baseId && s.stone === it.i);

/* ---------- validation ---------- */
function issues(i) {
  const s = team[i]; if (!s) return [];
  const out = [], base = SP[s.s];
  const tot = spTotal(s.sp);
  if (tot > SP_TOTAL) out.push(`SP total ${tot} > ${SP_TOTAL}`);
  if (s.sp.some(v => v > SP_MAX)) out.push(`A stat has more than ${SP_MAX} SP`);
  const ls = new Set(base.ls.map(m => D.moves[m].id));
  s.moves.forEach(m => { if (m && !ls.has(m)) out.push(`${MV[m] ? MV[m].n : m} is not in its learnset`); });
  if (s.moves.every(m => !m)) out.push('No moves');
  if (s.item && team.some((t, j) => t && j !== i && t.item === s.item)) out.push(`Item Clause: ${IT[s.item].n} is held twice`);
  if (team.some((t, j) => t && j !== i && SP[t.s].dex === base.dex)) out.push('Species Clause: duplicate species');
  if (s.ab && !base.ab.some(a => D.abilities[a].id === s.ab)) out.push('Ability not available');
  return out;
}

/* ---------- paste ---------- */
function slotPaste(s) {
  const base = SP[s.s];
  const L = [base.n + (s.item ? ` @ ${IT[s.item].n}` : '')];
  if (s.ab && AB[s.ab]) L.push(`Ability: ${AB[s.ab].n}`);
  L.push('Level: 50');
  const ev = s.sp.map((v, i) => v ? `${v} ${SLAB[i]}` : '').filter(Boolean);
  if (ev.length) L.push(`EVs: ${ev.join(' / ')}`);
  L.push(`${s.nat} Nature`);
  s.moves.forEach(m => { if (m && MV[m]) L.push(`- ${MV[m].n}`); });
  return L.join('\n');
}
const teamPaste = () => team.filter(Boolean).map(slotPaste).join('\n\n');

function importPaste(text) {
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const out = [];
  for (const b of blocks) {
    const lines = b.split('\n').map(l => l.trim());
    let [left, item] = lines[0].split(' @ ');
    left = left.replace(/\s*\((M|F)\)\s*$/, '').trim();
    const m = left.match(/\(([^)]+)\)\s*$/);
    const name = m ? m[1] : left;
    let e = SP[toid(name)];
    if (!e) continue;
    const slot = { s: e.base || e.id, item: null, ab: null, sp: [0, 0, 0, 0, 0, 0], nat: 'Serious', moves: [] };
    if (e.base) slot.item = D.items[e.stone].id;
    if (item && IT[toid(item)]) slot.item = toid(item);
    for (const l of lines.slice(1)) {
      if (l.startsWith('Ability:')) slot.ab = toid(l.slice(8));
      else if (l.startsWith('EVs:')) l.slice(4).split('/').forEach(p => {
        const mm = p.trim().match(/^(\d+)\s+(\w+)/); if (!mm) return;
        const k = SLAB.findIndex(x => x.toLowerCase() === mm[2].toLowerCase()); if (k >= 0) slot.sp[k] = Math.min(+mm[1], 999);
      });
      else if (/ Nature$/.test(l)) { const n = l.replace(/ Nature$/, '').trim(); if (AL[n]) slot.nat = n; }
      else if (l.startsWith('-')) { const id = toid(l.slice(1).split('/')[0]); if (MV[id]) slot.moves.push(id); }
    }
    while (slot.moves.length < 4) slot.moves.push(null);
    slot.moves = slot.moves.slice(0, 4);
    out.push(slot);
    if (out.length === 6) break;
  }
  return out;
}

/* ---------- persistence ---------- */
const save = () => { try { localStorage.setItem('tb-team', JSON.stringify(team)); } catch (e) {} };
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

/* ---------- render: team ---------- */
function renderTeam() {
  $('#team').innerHTML = team.map((s, i) => {
    if (!s) return `<div class="slot empty${i === sel ? ' sel' : ''}" data-slot="${i}">+</div>`;
    const e = shown(s), bad = issues(i).length, mega = megaOf(s), u = usageOf(s);
    const tip = [SP[s.s].n, mega ? `Mega Evolves into ${mega.n}${mega.ab[0] != null ? ' (' + D.abilities[mega.ab[0]].n + ')' : ''}` : '',
      u.u ? `${u.u}% usage` : u.src ? `Suggestions from ${u.src}` : 'No usage data', 'Drag to reorder'].filter(Boolean).join('\n');
    return `<div class="slot${i === sel ? ' sel' : ''}" data-slot="${i}" title="${esc(tip)}">
      <div class="spr s40" style="${sprStyle(e)}"></div>
      <div class="meta"><div class="nm">${esc(SP[s.s].n)}</div>
      <div class="sub">${s.item ? esc(IT[s.item].n) : 'No item'}</div>
      <div class="types">${e.t.map(tb).join('')}</div></div>
      <button class="x" data-del="${i}" title="Remove">${ic('x')}</button>${bad ? `<span class="warn" title="${esc(issues(i).join('\n'))}">${ic('warn')}</span>` : ''}</div>`;
  }).join('');
}

/* ---------- render: editor ---------- */
function renderEditor() {
  const s = team[sel], el = $('#editor');
  if (!s) { el.innerHTML = `<div class="empty-ed">Slot ${sel + 1} is empty.<br>Pick a Pokémon from the tiles →</div>`; return; }
  const base = SP[s.s], e = shown(s), mega = megaOf(s), u = usageOf(s);
  const uab = Object.fromEntries((u.ua || []).map(([i, p]) => [D.abilities[i].id, p]));
  const abil = base.ab.map(i => D.abilities[i]);
  const bs = e.bs;
  const al = AL[s.nat];
  const tot = spTotal(s.sp);
  let h = '';
  h += `<div class="ed-sec"><h3>Ability</h3><div class="chips">${abil.map(a =>
    `<button class="chip${a.id === s.ab ? ' on' : ''}" data-ab="${a.id}" title="${esc(a.d)}">${esc(a.n)}${uab[a.id] != null ? `<small>${uab[a.id]}%</small>` : ''}</button>`).join('')}</div></div>`;
  const it = s.item && IT[s.item];
  h += `<div class="ed-sec"><h3>Item</h3><button class="itembtn${tab === 'items' ? ' target' : ''}" data-open="items">
    ${it ? `<div class="ico s24" style="${icoStyle(it)}"></div><span>${esc(it.n)}</span>` : '<span class="fmt">Choose an item…</span>'}</button></div>`;
  h += `<div class="ed-sec"><h3><span>Moves</span><span>click a slot, then a tile</span></h3><div class="moveslots">${s.moves.map((m, i) => {
    const mv = m && MV[m];
    const cls = `mslot${tab === 'moves' && i === moveTarget ? ' target' : ''}${mv ? ' bt-' + mv.t : ' emptym'}`;
    return `<button class="${cls}" data-mslot="${i}" title="${mv ? esc(mv.d) : ''}">${mv
      ? `<span class="mn">${esc(mv.n)}</span><span class="ms">${CATN[mv.c]} · ${mv.bp > 0 ? mv.bp + ' BP' : mv.bp < 0 ? 'var. BP' : '—'}${mv.pr ? ` · ${mv.pr > 0 ? '+' : ''}${mv.pr} prio` : ''}</span>`
      : `Move ${i + 1}`}</button>`;
  }).join('')}</div></div>`;
  if (u.us && u.us.length) {   // current spread summary; click opens the full list
    const cur = u.us.find(([str]) => { const p = parseSpread(str); return p.nat === s.nat && p.sp.every((v, i) => v === s.sp[i]); });
    h += `<div class="ed-sec"><h3><span>Common spreads</span><span>${u.us.length} from usage</span></h3>
      <button class="spreadbtn" data-spreads><span>${cur ? `<b>${esc(parseSpread(cur[0]).nat)}</b> ${parseSpread(cur[0]).sp.join(' / ')}` : '<b>Custom</b> spread'}</span>
      <span class="fmt">${cur ? cur[1] + '% · ' : ''}Choose ${ic('chev')}</span></button></div>`;
  }
  // stat alignment: raise column + lower column; alignment name opens the full chart
  const up = al && al[1], dn = al && al[2];
  h += `<div class="ed-sec"><h3><span>Stat Alignment</span><span>click the name for the chart</span></h3><div class="alignpick">
    <div class="acol"><div class="h up">${ic('up')} Raise</div>${STATS.slice(1).map((k, i) => `<button class="up${k === up ? ' on' : ''}" data-up="${k}">${SLAB[i + 1]}</button>`).join('')}</div>
    <div class="acol"><div class="h dn">${ic('down')} Lower</div>${STATS.slice(1).map((k, i) => `<button class="dn${k === dn ? ' on' : ''}" data-dn="${k}">${SLAB[i + 1]}</button>`).join('')}</div>
    <button class="alname" data-alchart title="Open the Stat Alignment chart"><b>${esc(s.nat)}</b><small>${al && al[1] ? `+${SLAB[STATS.indexOf(al[1])]} / −${SLAB[STATS.indexOf(al[2])]}` : 'neutral'}</small><span class="fmt">Chart ${ic('chev')}</span></button>
  </div></div>`;
  h += `<div class="ed-sec"><h3><span>Stat Points</span><span class="sptotal${tot > SP_TOTAL ? ' over' : ''}" id="sptot">${tot} / ${SP_TOTAL}</span></h3><div class="stats">${STATS.map((k, i) => {
    const cls = k === up ? ' up' : k === dn ? ' dn' : '';
    return `<span class="lab${cls}">${SLAB[i]}</span><span class="base">${bs[i]}</span>
      <button class="spb" data-spset="${i}" data-to="min" title="0 SP">min</button>
      <button class="spb tick" data-spset="${i}" data-to="-1" title="−1 SP">−</button>
      <input type="range" min="0" max="${SP_MAX}" value="${s.sp[i]}" data-sp="${i}">
      <button class="spb tick" data-spset="${i}" data-to="+1" title="+1 SP">+</button>
      <button class="spb" data-spset="${i}" data-to="max" title="As much as allowed (max ${SP_MAX})">max</button>
      <input type="number" min="0" max="${SP_MAX}" value="${s.sp[i]}" data-spn="${i}">
      <span class="val" data-val="${i}">${statVal(bs, s.sp, s.nat, i)}</span>`;
  }).join('')}</div></div>`;
  const iss = issues(sel);
  if (iss.length) h += `<div class="issues">${iss.map(x => `<div>${ic('warn')} ${esc(x)}</div>`).join('')}</div>`;
  el.innerHTML = h;
}

function updateStatsDom() {
  const s = team[sel]; if (!s) return;
  const bs = shown(s).bs, tot = spTotal(s.sp);
  STATS.forEach((k, i) => {
    $(`[data-sp="${i}"]`).value = s.sp[i];
    const n = $(`[data-spn="${i}"]`); if (document.activeElement !== n) n.value = s.sp[i];
    $(`[data-val="${i}"]`).textContent = statVal(bs, s.sp, s.nat, i);
  });
  const t = $('#sptot'); t.textContent = `${tot} / ${SP_TOTAL}`; t.classList.toggle('over', tot > SP_TOTAL);
}

/* ---------- stat alignment ---------- */
const natFor = (up, dn) => (up && dn && up !== dn && (D.aligns.find(a => a[1] === up && a[2] === dn) || [])[0]) || 'Serious';
// pick a raise/lower; the other half is kept, or chosen automatically when the set is neutral
function setAlign(kind, stat) {
  const s = team[sel], al = AL[s.nat], bs = shown(s).bs;
  let up = al && al[1], dn = al && al[2];
  const offense = (excl) => ['atk', 'spa'].filter(k => k !== excl);
  if (kind === 'up') {
    if (up === stat) { s.nat = 'Serious'; return; }
    up = stat;
    if (!dn || dn === up) {   // auto: lower the attacking stat this set uses least
      const c = offense(up).sort((x, y) => (s.sp[STATS.indexOf(x)] - s.sp[STATS.indexOf(y)]) || (bs[STATS.indexOf(x)] - bs[STATS.indexOf(y)]));
      dn = c[0];
    }
  } else {
    if (dn === stat) { s.nat = 'Serious'; return; }
    dn = stat;
    if (!up || up === dn) {   // auto: raise the attacking stat this set uses most, else Speed
      const c = offense(dn).sort((x, y) => (s.sp[STATS.indexOf(y)] - s.sp[STATS.indexOf(x)]) || (bs[STATS.indexOf(y)] - bs[STATS.indexOf(x)]));
      up = c.length && s.sp[STATS.indexOf(c[0])] > 0 ? c[0] : (dn === 'spe' ? c[0] : 'spe');
    }
  }
  s.nat = natFor(up, dn);
}
function openSpreads() {
  const s = team[sel]; if (!s) return;
  const u = usageOf(s), bs = shown(s).bs;
  let h = `<table class="sptable"><thead><tr><th>Alignment</th>${SLAB.map(l => `<th>${l}</th>`).join('')}<th>Use</th></tr></thead><tbody>`;
  for (const [str, p] of u.us || []) {
    const { nat, sp } = parseSpread(str), al = AL[nat];
    const on = nat === s.nat && sp.every((v, i) => v === s.sp[i]);
    h += `<tr class="${on ? 'on' : ''}" data-spread="${esc(str)}"><td><b>${esc(nat)}</b></td>${sp.map((v, i) => {
      const cls = al && al[1] === STATS[i] ? 'up' : al && al[2] === STATS[i] ? 'dn' : '';
      return `<td class="${cls}"><span class="spv">${v || '·'}</span><small>${statVal(bs, sp, nat, i)}</small></td>`;
    }).join('')}<td class="pct">${p}%</td></tr>`;
  }
  $('#spread-list').innerHTML = h + '</tbody></table>';
  $('#dlg-spreads').showModal();
}
function openAlignChart() {
  const s = team[sel]; if (!s) return;
  const byPair = {}; D.aligns.forEach(([n, r, l]) => { if (r) byPair[r + l] = n; });
  let h = `<div class="aligns"><span></span>${SLAB.slice(1).map(l => `<span class="h dn">${ic('down')} ${l}</span>`).join('')}`;
  STATS.slice(1).forEach((r, ri) => {
    h += `<span class="h up" style="text-align:right;align-self:center">${ic('up')} ${SLAB[ri + 1]}</span>`;
    STATS.slice(1).forEach(l => {
      const n = r === l ? null : byPair[r + l];
      h += n ? `<button class="${n === s.nat ? 'on' : ''}" data-nat="${n}">${n}</button>` : '<span class="diag">—</span>';
    });
  });
  h += `<span></span><button class="serious${s.nat === 'Serious' ? ' on' : ''}" data-nat="Serious">Serious (neutral)</button></div>`;
  $('#align-chart').innerHTML = h;
  $('#dlg-align').showModal();
}

/* ---------- render: picker ---------- */
function seg(name, opts, cur) {
  return `<span class="seg">${opts.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" data-set="${name}" data-v="${v}">${l}</button>`).join('')}</span>`;
}
function typeFilter(set) {
  return `<div class="typefilter">${TYPES.map(t => `<button class="t-${t}${set.has(t) ? ' on' : ''}" data-type="${t}">${t}</button>`).join('')}${set.size ? '<button class="clear" data-type="">clear</button>' : ''}</div>`;
}

function renderToolbar() {
  const v = view[tab], tb = $('#toolbar');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'paste') { tb.innerHTML = ''; tb.style.display = 'none'; return; }
  tb.style.display = '';
  const search = `<input type="search" id="q" placeholder="Filter (just type)" value="${esc(v.q)}">`;
  if (tab === 'pokemon') tb.innerHTML = `${search}
    <label>Sort ${seg('sort', [['name', 'A–Z'], ['usage', 'Usage'], ['dex', 'Dex'], ['bst', 'BST'], ['hp', 'HP'], ['atk', 'Atk'], ['def', 'Def'], ['spa', 'SpA'], ['spd', 'SpD'], ['spe', 'Spe']], v.sort)}</label>
    <label>Group ${seg('group', [['none', 'None'], ['type', 'Type']], v.group)}</label>
    <button class="${v.megas ? 'on' : ''}" data-toggle="megas">Megas</button>
    <button class="${v.hideTeam ? 'on' : ''}" data-toggle="hideTeam">Hide team</button>
    ${typeFilter(v.types)}`;
  else if (tab === 'moves') tb.innerHTML = `${search}
    <label>Sort ${seg('sort', [['usage', 'Usage'], ['name', 'A–Z'], ['bp', 'Power'], ['acc', 'Accuracy'], ['pr', 'Priority'], ['pp', 'PP']], v.sort)}</label>
    <label>Group ${seg('group', [['none', 'None'], ['type', 'Type'], ['cat', 'Category']], v.group)}</label>
    ${seg('cat', [['', 'All'], ['p', 'Physical'], ['s', 'Special'], ['t', 'Status']], v.cat)}
    ${typeFilter(v.types)}`;
  else tb.innerHTML = `${search}
    <label>Sort ${seg('sort', [['usage', 'Usage'], ['name', 'A–Z']], v.sort)}</label>
    <label>Group ${seg('group', [['none', 'None'], ['cat', 'Category']], v.group)}</label>
    <button class="${v.stones ? 'on' : ''}" data-toggle="stones">All Mega Stones</button>`;
}

function grouped(list, keyFn, order) {
  const g = new Map();
  for (const x of list) for (const k of [].concat(keyFn(x))) { if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  const keys = [...g.keys()].sort((a, b) => order ? order.indexOf(a) - order.indexOf(b) : String(a).localeCompare(String(b)));
  return keys.map(k => [k, g.get(k)]);
}
const matchQ = (n, q) => !q || toid(n).includes(toid(q));

function renderGrid() {
  const grid = $('#grid'), v = view[tab];
  let html = '';
  if (tab === 'pokemon') {
    const onTeam = new Set(team.filter(Boolean).map(t => SP[t.s].dex));
    const cur = team[sel];
    let list = D.species.filter(e => (v.megas || !e.base) && matchQ(e.n, v.q) &&
      (!v.types.size || e.t.some(t => v.types.has(t))) && (!v.hideTeam || !onTeam.has(e.dex)));
    const si = STATS.indexOf(v.sort);
    const key = v.sort === 'usage' ? e => -(e.u || 0) : v.sort === 'dex' ? e => e.dex : v.sort === 'bst' ? e => -e.bs.reduce((a, b) => a + b) : si >= 0 ? e => -e.bs[si] : null;
    list.sort((a, b) => (key ? key(a) - key(b) : 0) || a.n.localeCompare(b.n));
    const badge = e => v.sort === 'dex' ? `#${e.dex}` : v.sort === 'bst' ? e.bs.reduce((a, b) => a + b) : si >= 0 ? e.bs[si] : e.u ? e.u.toFixed(1) + '%' : '';
    const tile = e => {
      const on = cur && (cur.s === e.id || (e.base && cur.s === e.base && megaOf(cur) === e));
      return `<div class="tile${on ? ' on' : ''}${onTeam.has(e.dex) && !on ? ' dim' : ''}" data-pk="${e.id}" title="${esc(e.n)} — ${e.t.join('/')} — ${e.bs.join('/')}">
        <span class="badge${v.sort !== 'name' ? ' hi' : ''}">${badge(e)}</span>
        <div class="spr" style="${sprStyle(e)}"></div><div class="nm">${esc(e.base ? SP[e.base].n : e.n)}</div>${e.base ? `<div class="mg">${esc(e.n.slice(SP[e.base].n.length + 1).replace(/-/g, ' '))}</div>` : ''}
        <div class="tps">${e.t.map(t => `<i class="t-${t}"></i>`).join('')}</div></div>`;
    };
    html = v.group === 'type'
      ? grouped(list, e => e.t, TYPES).map(([k, l]) => `<div class="grp"><h4>${tb(k)} ${l.length}</h4><div class="tiles pk">${l.map(tile).join('')}</div></div>`).join('')
      : `<div class="tiles pk">${list.map(tile).join('')}</div>`;
    if (!list.length) html = '<div class="none">No Pokémon match.</div>';
  } else if (tab === 'moves') {
    const s = team[sel];
    if (!s) { grid.innerHTML = '<div class="none">Pick a Pokémon first.</div>'; return; }
    const u = usageOf(s), uses = Object.fromEntries((u.um || []).map(([m, p]) => [m, p]));
    const chosen = new Set(s.moves.filter(Boolean));
    let list = SP[s.s].ls.map(i => D.moves[i]).filter(m => matchQ(m.n, v.q) && (!v.types.size || v.types.has(m.t)) && (!v.cat || m.c === v.cat));
    const keyf = {
      usage: m => -(uses[m.i] || 0), name: () => 0, bp: m => -(m.bp < 0 ? 0.5 : m.bp), acc: m => -(m.acc || 101), pr: m => -m.pr, pp: m => -m.pp,
    }[v.sort];
    list.sort((a, b) => keyf(a) - keyf(b) || a.n.localeCompare(b.n));
    const tile = m => {
      const p = uses[m.i];
      return `<div class="tile bt-${m.t}${chosen.has(m.id) ? ' on' : ''}" data-mv="${m.id}" title="${esc(m.d)}">
        <span class="badge${p ? ' hi' : ''}">${p ? p + '%' : ''}</span><div class="nm">${esc(m.n)}</div>
        <div class="ln">${tb(m.t)}<span class="cat cat-${m.c}">${CATN[m.c].slice(0, 4)}</span>
        <span>${m.bp > 0 ? m.bp + ' BP' : m.bp < 0 ? 'var' : '—'}</span><span>${m.acc ? m.acc + '%' : '∞'}</span>
        ${m.pr ? `<span>${m.pr > 0 ? '+' : ''}${m.pr}</span>` : ''}<span>${m.pp} PP</span></div>
        ${p ? `<div class="bar" style="width:${Math.min(100, p)}%"></div>` : ''}</div>`;
    };
    html = v.group === 'type' ? grouped(list, m => m.t, TYPES).map(([k, l]) => `<div class="grp"><h4>${tb(k)} ${l.length}</h4><div class="tiles mv">${l.map(tile).join('')}</div></div>`).join('')
      : v.group === 'cat' ? grouped(list, m => m.c, ['p', 's', 't']).map(([k, l]) => `<div class="grp"><h4>${CATN[k]} ${l.length}</h4><div class="tiles mv">${l.map(tile).join('')}</div></div>`).join('')
      : `<div class="tiles mv">${list.map(tile).join('')}</div>`;
    if (!list.length) html = '<div class="none">No moves match.</div>';
  } else if (tab === 'items') {
    const s = team[sel];
    const u = s ? usageOf(s) : null;
    const uses = u && u.ui ? Object.fromEntries(u.ui.map(([i, p]) => [i, p])) : null;
    const held = new Map(team.map((t, i) => t && i !== sel && t.item ? [t.item, i] : null).filter(Boolean));
    let list = D.items.filter(it => matchQ(it.n, v.q) && (it.cat !== 'Mega Stone' || v.stones || (s && stoneFits(it, s.s)) || v.q));
    const sc = it => uses ? (uses[it.i] || 0) * 1000 + it.u : it.u;
    list.sort((a, b) => (v.sort === 'usage' ? sc(b) - sc(a) : 0) || a.n.localeCompare(b.n));
    const tile = it => {
      const p = uses ? uses[it.i] : null, h = held.get(it.id);
      return `<div class="tile${s && s.item === it.id ? ' on' : ''}${h != null ? ' dim' : ''}" data-it="${it.id}" title="${esc(it.d)}${h != null ? `\n(held by ${SP[team[h].s].n})` : ''}">
        <span class="badge${p ? ' hi' : ''}">${p ? p + '%' : ''}</span>
        <div class="ico" style="${icoStyle(it)}"></div><div><div class="nm">${esc(it.n)}</div><div class="sub">${h != null ? 'on ' + esc(SP[team[h].s].n) : esc(it.cat)}</div></div></div>`;
    };
    const order = ['Mega Stone', 'Berry', 'Power Boost', 'Stat Boost', 'Defense', 'Recovery', 'Effect Extend', 'Consumable', 'Other', 'Held'];
    const none = s ? `<div class="tile${!s.item ? ' on' : ''}" data-it=""><div class="ico"></div><div class="nm">No item</div></div>` : '';
    html = v.group === 'cat'
      ? (none ? `<div class="grp"><h4>None</h4><div class="tiles it">${none}</div></div>` : '') +
        grouped(list, it => it.cat, order).map(([k, l]) => `<div class="grp"><h4>${esc(k)} ${l.length}</h4><div class="tiles it">${l.map(tile).join('')}</div></div>`).join('')
      : `<div class="tiles it">${none}${list.map(tile).join('')}</div>`;
  } else {
    html = `<div class="pastebox"><textarea readonly id="paste-out">${esc(teamPaste())}</textarea>
      <div><button class="primary" data-copy>Copy paste</button> <span class="fmt">Pokémon Showdown format · EVs line = Stat Points</span></div></div>`;
  }
  grid.innerHTML = html;
  layoutRows();
}

/* rows per column = as many tiles as fit the visible height; columns overflow sideways */
const BASE_H = { pokemon: 98, moves: 48, items: 46 };   // tile heights at scale 1 (style.css)
function layoutRows() {
  const g = $('#grid'), h = tab !== 'paste';
  g.classList.toggle('h', h);
  $('#pager').style.visibility = h ? '' : 'hidden';
  if (!h) return;
  if (g.querySelector('.tiles > .tile')) {
    // add one more row than fits at full size and shrink every tile (min 75%) so the rows fill the height
    const hdr = g.querySelector('.grp > h4'), gap = 6, bh = BASE_H[tab];
    const avail = g.clientHeight - 16 - (hdr ? hdr.offsetHeight + 8 : 0) - 1;
    let rows = Math.max(1, Math.ceil((avail + gap) / (bh + gap)));
    let sc = avail / (rows * (bh + gap) - gap);
    if (sc < 0.75) { rows = Math.max(1, rows - 1); sc = 1; }
    sc = Math.min(1, sc);
    g.style.setProperty('--rows', rows);
    g.style.setProperty('--s', Math.floor(sc * 1000) / 1000);
  }
  updatePager();
}
function pageStep() {
  const g = $('#grid'), t = g.querySelector('.tiles > .tile');
  if (!t) return g.clientWidth;
  const col = t.getBoundingClientRect().width + 6 * (parseFloat(g.style.getPropertyValue('--s')) || 1);
  return Math.max(col, Math.floor((g.clientWidth - 16) / col) * col);
}
function updatePager() {
  const g = $('#grid'), step = pageStep();
  const max = Math.max(0, g.scrollWidth - g.clientWidth);
  const pages = max > 1 ? Math.ceil(max / step) + 1 : 1;
  const page = g.scrollLeft >= max - 1 ? pages : Math.min(pages, Math.round(g.scrollLeft / step) + 1);
  $('#pg-n').textContent = `${page} / ${pages}`;
  $('#pg-first').disabled = $('#pg-prev').disabled = g.scrollLeft <= 0;
  $('#pg-last').disabled = $('#pg-next').disabled = g.scrollLeft >= max - 1;
}
function flip(dir) { const g = $('#grid'); g.scrollLeft = Math.round(g.scrollLeft / pageStep() + dir) * pageStep(); updatePager(); }

function renderPicker() { renderToolbar(); renderGrid(); }
function render() { renderTeam(); renderEditor(); renderPicker(); save(); }
const keepScroll = fn => { const g = $('#grid'), t = g.scrollTop, l = g.scrollLeft; fn(); g.scrollTop = t; g.scrollLeft = l; updatePager(); };

/* ---------- actions ---------- */
function resetScroll() { const g = $('#grid'); g.scrollTop = 0; g.scrollLeft = 0; }
function setTab(t) { tab = t; resetScroll(); renderEditor(); renderPicker(); }
function selectSlot(i) {
  sel = i; moveTarget = Math.max(0, team[i] ? team[i].moves.findIndex(m => !m) : 0);
  if (moveTarget < 0) moveTarget = 0;
  if (!team[i]) tab = 'pokemon';
  render();
}
function pickPokemon(id) {
  const e = SP[id];
  team[sel] = newSlot(e);
  moveTarget = Math.max(0, team[sel].moves.findIndex(m => !m));
  view.pokemon.q = '';
  tab = 'moves';
  resetScroll();
  render();
}
function pickMove(id) {
  const s = team[sel]; if (!s) return;
  const at = s.moves.indexOf(id);
  if (at >= 0) { s.moves[at] = null; moveTarget = at; }
  else {
    const slot = s.moves[moveTarget] == null ? moveTarget : (s.moves.indexOf(null) >= 0 ? s.moves.indexOf(null) : moveTarget);
    s.moves[slot] = id;
    const nxt = s.moves.indexOf(null);
    moveTarget = nxt >= 0 ? nxt : slot;
  }
  renderTeam(); renderEditor(); keepScroll(renderGrid); save();
}
function pickItem(id) {
  const s = team[sel]; if (!s) return;
  s.item = id || null;
  render();
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 1400); }
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(msg);
}

/* ---------- events ---------- */
function bind() {
  let drag = null, justDragged = false;
  $('#team').addEventListener('pointerdown', e => {
    const el = e.target.closest('.slot[data-slot]');
    if (!el || e.button !== 0 || e.target.closest('[data-del]')) return;
    drag = { from: +el.dataset.slot, x: e.clientX, y: e.clientY, on: false, el, to: null };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 || !team[drag.from]) return;
      drag.on = true; drag.el.classList.add('dragging'); document.body.classList.add('dragging-slot');
    }
    drag.el.style.transform = `translate(${e.clientX - drag.x}px, ${e.clientY - drag.y}px)`;
    drag.el.style.pointerEvents = 'none';
    const over = document.elementFromPoint(e.clientX, e.clientY);
    const t = over && over.closest('.slot[data-slot]');
    document.querySelectorAll('.slot.drop').forEach(x => x.classList.remove('drop'));
    drag.to = t ? +t.dataset.slot : null;
    if (t && drag.to !== drag.from) t.classList.add('drop');
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    document.body.classList.remove('dragging-slot');
    if (!d.on) return;
    justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    if (d.to != null && d.to !== d.from) {
      const selObj = team[sel];
      const [x] = team.splice(d.from, 1); team.splice(d.to, 0, x);
      sel = selObj ? team.indexOf(selObj) : d.to;   // selection follows its Pokémon
      render();
    } else renderTeam();
  });
  $('#team').addEventListener('click', e => {
    if (justDragged) return;
    const d = e.target.closest('[data-del]');
    if (d) { e.stopPropagation(); team[+d.dataset.del] = null; selectSlot(+d.dataset.del); return; }
    const s = e.target.closest('[data-slot]'); if (s) selectSlot(+s.dataset.slot);
  });
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('#editor').addEventListener('click', e => {
    const s = team[sel]; if (!s) return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.ab) { s.ab = t.dataset.ab; render(); }
    else if (t.dataset.open) setTab(t.dataset.open);
    else if (t.dataset.mslot != null) { moveTarget = +t.dataset.mslot; if (tab !== 'moves') setTab('moves'); else renderEditor(); }
    else if (t.dataset.spreads != null) openSpreads();
    else if (t.dataset.up) { setAlign('up', t.dataset.up); render(); }
    else if (t.dataset.dn) { setAlign('dn', t.dataset.dn); render(); }
    else if (t.dataset.alchart != null) openAlignChart();
    else if (t.dataset.spset != null) {
      const i = +t.dataset.spset, to = t.dataset.to, room = SP_TOTAL - (spTotal(s.sp) - s.sp[i]);
      const v = to === 'min' ? 0 : to === 'max' ? SP_MAX : s.sp[i] + (+to);
      s.sp[i] = Math.max(0, Math.min(SP_MAX, room, v));
      renderTeam(); renderEditor(); save(); if (tab === 'paste') renderGrid();
    }
  });
  $('#editor').addEventListener('contextmenu', e => {
    const t = e.target.closest('[data-mslot]'); if (!t || !team[sel]) return;
    e.preventDefault(); team[sel].moves[+t.dataset.mslot] = null; moveTarget = +t.dataset.mslot; render();
  });
  $('#editor').addEventListener('input', e => {
    const s = team[sel]; if (!s) return;
    const k = e.target.dataset.sp ?? e.target.dataset.spn; if (k == null) return;
    let v = Math.max(0, Math.min(SP_MAX, parseInt(e.target.value, 10) || 0));
    const others = spTotal(s.sp) - s.sp[k];
    v = Math.min(v, SP_TOTAL - others);
    s.sp[k] = Math.max(0, v);
    updateStatsDom();
  });
  $('#editor').addEventListener('change', e => { if (e.target.dataset.sp != null || e.target.dataset.spn != null) { renderTeam(); renderEditor(); save(); if (tab === 'paste') renderGrid(); } });

  $('#toolbar').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const v = view[tab];
    if (b.dataset.set) v[b.dataset.set] = b.dataset.v;
    else if (b.dataset.toggle) v[b.dataset.toggle] = !v[b.dataset.toggle];
    else if (b.dataset.type != null) { const t = b.dataset.type; if (!t) v.types.clear(); else v.types.has(t) ? v.types.delete(t) : v.types.add(t); }
    resetScroll(); renderPicker();
  });
  $('#toolbar').addEventListener('input', e => {
    if (e.target.id !== 'q') return;
    view[tab].q = e.target.value; resetScroll(); renderGrid();
  });
  $('#toolbar').addEventListener('keydown', e => {
    if (e.target.id !== 'q') return;
    if (e.key === 'Enter') { const f = $('#grid .tile:not(.dim)') || $('#grid .tile'); if (f) f.click(); }
    if (e.key === 'Escape') { view[tab].q = ''; e.target.value = ''; e.target.blur(); renderGrid(); }
  });
  $('#grid').addEventListener('click', e => {
    if (e.target.closest('[data-copy]')) return copy(teamPaste(), 'Paste copied');
    const t = e.target.closest('.tile'); if (!t) return;
    if (t.dataset.pk) pickPokemon(t.dataset.pk);
    else if (t.dataset.mv) pickMove(t.dataset.mv);
    else if (t.dataset.it != null) pickItem(t.dataset.it);
  });
  // type-to-filter: any printable key outside inputs goes into the filter box
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, textarea, select') || $('dialog[open]')) return;
    if (/^[1-6]$/.test(e.key)) { selectSlot(+e.key - 1); e.preventDefault(); return; }
    if (e.key.length === 1 && /\S/.test(e.key) && tab !== 'paste') {
      const q = $('#q'); if (q) { q.focus(); q.value = ''; view[tab].q = ''; }
    }
  });

  const g = $('#grid');
  g.addEventListener('wheel', e => {
    if (!g.classList.contains('h') || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault(); g.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 40 : 1);
  }, { passive: false });
  g.addEventListener('scroll', () => requestAnimationFrame(updatePager), { passive: true });
  $('#pg-prev').onclick = () => flip(-1);
  $('#pg-next').onclick = () => flip(1);
  $('#pg-first').onclick = () => { g.scrollLeft = 0; updatePager(); };
  $('#pg-last').onclick = () => { g.scrollLeft = g.scrollWidth; updatePager(); };
  // re-fit rows whenever the tile area changes size (window resize, zoom, toolbar wrapping)
  let rz; new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(layoutRows); }).observe(g);
  document.addEventListener('keydown', e => {
    if (e.target.matches('textarea, select') || $('dialog[open]') || tab === 'paste') return;
    if (e.key === 'PageDown') { e.preventDefault(); flip(1); }
    else if (e.key === 'PageUp') { e.preventDefault(); flip(-1); }
    else if (e.key === 'Home' && !e.target.matches('input')) { e.preventDefault(); g.scrollLeft = 0; updatePager(); }
    else if (e.key === 'End' && !e.target.matches('input')) { e.preventDefault(); g.scrollLeft = g.scrollWidth; updatePager(); }
  });
  $('#spread-list').addEventListener('click', e => {
    const r = e.target.closest('[data-spread]'); if (!r || !team[sel]) return;
    const p = parseSpread(r.dataset.spread); if (AL[p.nat]) team[sel].nat = p.nat; team[sel].sp = p.sp;
    $('#dlg-spreads').close(); render();
  });
  $('#align-chart').addEventListener('click', e => {
    const b = e.target.closest('[data-nat]'); if (!b || !team[sel]) return;
    team[sel].nat = b.dataset.nat; $('#dlg-align').close(); render();
  });
  $('#btn-copy').onclick = () => copy(teamPaste(), 'Paste copied');
  $('#btn-link').onclick = () => { const url = location.href.split('#')[0] + '#t=' + b64u(teamPaste()); copy(url, 'Link copied'); };
  $('#btn-new').onclick = () => { if (team.some(Boolean) && !confirm('Clear the current team?')) return; team = [null, null, null, null, null, null]; selectSlot(0); };
  $('#btn-import').onclick = () => { $('#import-text').value = ''; $('#dlg-import').showModal(); };
  $('#dlg-import').addEventListener('close', () => {
    if ($('#dlg-import').returnValue !== 'ok') return;
    const t = importPaste($('#import-text').value);
    if (!t.length) return toast('Nothing recognised');
    team = [...t, ...Array(6 - t.length).fill(null)];
    selectSlot(0); toast(`Imported ${t.length} Pokémon`);
  });
  $('#btn-theme').onclick = () => {
    const n = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = n; try { localStorage.setItem('tb-theme', n); } catch (e) {}
  };
}

/* ---------- boot ---------- */
fetch('data/data.json?v=' + (document.documentElement.dataset.ver || '')).then(r => r.json()).then(d => {
  D = d;
  D.species.forEach((s, i) => { s.i = i; SP[s.id] = s; });
  D.moves.forEach((m, i) => { m.i = i; MV[m.id] = m; });
  D.items.forEach((it, i) => { it.i = i; IT[it.id] = it; });
  D.abilities.forEach(a => { if (!AB[a.id]) AB[a.id] = a; });
  D.aligns.forEach(a => AL[a[0]] = a);
  $('#fmt').textContent = `Champions VGC Reg ${D.format} · usage: ${D.stats}`;
  const h = location.hash.match(/^#t=(.+)/);
  if (h) { try { const t = importPaste(unb64u(h[1])); if (t.length) team = [...t, ...Array(6 - t.length).fill(null)]; } catch (e) {} history.replaceState(null, '', location.pathname); }
  else { try { const t = JSON.parse(localStorage.getItem('tb-team')); if (Array.isArray(t) && t.length === 6) team = t.map(x => x && SP[x.s] ? x : null); } catch (e) {} }
  sel = Math.max(0, team.findIndex(x => !x)); if (team.every(Boolean)) sel = 0;
  tab = team[sel] ? 'moves' : 'pokemon';
  bind(); render();
});
})();
