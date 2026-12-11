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
let sel = 0, mode = 'pokemon', moveTarget = null;   // mode = which list fills the picker: 'pokemon' | 'moves' | 'items'
const view = {
  pokemon: { sort: 'name', dir: 1, stat: 'bst', group: 'none', type: '', q: '', megas: true, hideTeam: false },
  moves: { sort: 'usage', dir: 1, group: 'none', type: '', q: '', cat: '' },
  items: { sort: 'usage', group: 'none', q: '', stones: false },
};
const VIEW0 = JSON.parse(JSON.stringify(view));   // defaults the Clear button returns to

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
const IC = {"up": "M12 19V5M6 11l6-6 6 6", "down": "M12 5v14M18 13l-6 6-6-6", "warn": "M12 4l9 16H3zM12 10v4M12 17v.5", "chev": "M6 9l6 6 6-6", "x": "M6 6l12 12M18 6L6 18", "check": "M5 12.5l4.5 4.5L19 7", "cycle": "M20 11a8 8 0 0 0-14.9-3M4 5v4h4M4 13a8 8 0 0 0 14.9 3M20 19v-4h-4", "right": "M9 6l6 6-6 6"};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const dot = t => `<i class="dot t-${t}"></i>`;
const ty = t => `<span class="ty">${dot(t)}${t}</span>`;
const ZERO = [0, 0, 0, 0, 0, 0];
// 'up' when a stat ends above its untouched value (Stat Points and/or alignment), 'dn' when below
const tone = (bs, sp, nat, i) => { const v = statVal(bs, sp, nat, i), n = statVal(bs, ZERO, 'Serious', i); return v > n ? 'up' : v < n ? 'dn' : ''; };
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
const save = () => { try { localStorage.setItem('tb-team', JSON.stringify(team)); } catch (e) {} refreshTeamsBtn(); };
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

/* ---------- saved teams (this browser's localStorage) ---------- */
const loadSaved = () => { try { const t = JSON.parse(localStorage.getItem('tb-teams')); return Array.isArray(t) ? t : []; } catch (e) { return []; } };
const storeSaved = l => { try { localStorage.setItem('tb-teams', JSON.stringify(l)); return true; } catch (e) { toast('Could not save: browser storage is unavailable'); return false; } };
let teamName = ''; try { teamName = localStorage.getItem('tb-name') || ''; } catch (e) {}
const setName = n => { teamName = n; try { localStorage.setItem('tb-name', n); } catch (e) {} refreshTeamsBtn(); };
// the Teams button names the loaded team and says when it has changes that are not saved
function refreshTeamsBtn() {
  const b = $('#btn-teams'); if (!b || !D) return;
  const rec = teamName && loadSaved().find(t => t.name === teamName);
  b.textContent = rec ? `Teams: ${teamName}${rec.paste !== teamPaste() ? ' (unsaved)' : ''}` : 'Teams';
}
function renderSaved() {
  const l = loadSaved();
  $('#team-list').innerHTML = l.length ? l.map((t, i) => {
    const mons = importPaste(t.paste);
    return `<div class="trow${t.name === teamName ? ' on' : ''}"><button class="tload" data-load="${i}" title="Load this team">
      <span class="tn">${esc(t.name)}</span><span class="tsprs">${mons.map(m => `<span class="spr s32" style="${sprStyle(shown(m))}"></span>`).join('')}</span>
      <small>${new Date(t.at).toLocaleDateString()}</small></button><button class="cx2" data-rm="${i}" title="Delete" aria-label="Delete ${esc(t.name)}">${ic('x')}</button></div>`;
  }).join('') : '<p class="fmt">No saved teams yet. Teams are kept in this browser only.</p>';
}
function saveTeam() {
  const name = $('#team-name').value.trim();
  if (!name) return toast('Give the team a name');
  if (!team.some(Boolean)) return toast('The team is empty');
  const l = loadSaved(), at = l.findIndex(t => t.name === name), rec = { name, paste: teamPaste(), at: Date.now() };
  if (at >= 0) l[at] = rec; else l.unshift(rec);
  if (!storeSaved(l)) return;
  setName(name); refreshTeamsBtn(); renderSaved(); toast(at >= 0 ? `Updated “${name}”` : `Saved “${name}”`);
}

/* ---------- undo: every change to the team can be taken back (Undo button in the message, or Ctrl+Z) ---------- */
const hist = [];
function snap() {
  const st = JSON.stringify({ team, sel, name: teamName });
  if (hist[hist.length - 1] !== st) { hist.push(st); if (hist.length > 60) hist.shift(); }
}
function undo() {
  if (!hist.length) return toast('Nothing to undo');
  const st = JSON.parse(hist.pop());
  team = st.team; sel = st.sel; setName(st.name); moveTarget = null;
  mode = team[sel] ? (mode === 'pokemon' ? 'moves' : mode) : 'pokemon';
  render(); toast('Undone');
}

/* ---------- render: team rail ---------- */
function status(i) {
  const s = team[i], iss = issues(i);
  if (iss.length) return ['warn', iss.join('\n')];
  const open = [], nb = s.moves.filter(m => !m).length;
  if (nb) open.push(`${nb} empty move slot${nb > 1 ? 's' : ''}`);
  if (!s.item) open.push('no item');
  return open.length ? ['warn', 'Legal, but not filled in: ' + open.join(', ')] : ['ok', 'Complete and legal'];
}
function renderTeam() {
  $('#team').innerHTML = team.map((s, i) => {
    const cls = `card${i === sel ? ' sel' : ''}`;
    if (!s) return `<div class="${cls} empty" data-slot="${i}" tabindex="0" aria-label="Slot ${i + 1}: add a Pokémon"><span>+ Add Pokémon</span></div>`;
    const e = shown(s), mega = megaOf(s), u = usageOf(s), it = s.item && IT[s.item], st = status(i);
    const tip = [mega ? `Mega Evolves into ${mega.n}` : '', u.src ? `Suggested set from ${u.src}` : '', 'Drag to reorder'].filter(Boolean).join('\n');
    return `<div class="${cls}" data-slot="${i}" tabindex="0" aria-label="Slot ${i + 1}: ${esc(SP[s.s].n)}" title="${esc(tip)}">
      <div class="ctop"><div class="cid"><button class="cspr" data-chg="${i}" data-tip="p:${e.id}" data-hint="Click to change Pokémon"><span class="spr s52" style="${sprStyle(e)}"></span></button>
        <div class="cinfo"><span class="cname">${esc(SP[s.s].n)}${mega ? ' <small>Mega</small>' : ''}</span><span class="tys">${e.t.map(ty).join('')}</span>
        <button class="cline${i === sel && mode === 'items' ? ' target' : ''}" data-go="items"${it ? ` data-tip="i:${it.id}"` : ''} data-hint="Click to show all items">${it ? `<span class="ico s16" style="${icoStyle(it)}"></span><span>${esc(it.n)}</span>` : '<em>No item</em>'}<span class="aff">${ic('right')}</span></button>
        <button class="cline" data-abn${s.ab && AB[s.ab] ? ` data-tip="a:${s.ab}"` : ''} data-hint="${SP[s.s].ab.length > 1 ? 'Click for the next ability: ' + esc(SP[s.s].ab.map(a => D.abilities[a].n).join(' → ')) : 'Its only ability'}"><span>${s.ab && AB[s.ab] ? esc(AB[s.ab].n) : '<em>No ability</em>'}</span>${SP[s.s].ab.length > 1 ? `<span class="aff">${ic('cycle')}</span>` : ''}</button></div></div>
      <div class="cmoves">${s.moves.map((m, k) => { const mv = m && MV[m];
        return `<button class="cm${i === sel && mode === 'moves' && k === moveTarget ? ' target' : ''}${mv ? '' : ' blank'}" data-cm="${k}" ${mv ? `data-tip="m:${mv.id}" data-hint="Click, then pick a move to replace this one. Right-click to clear."` : 'title="Empty move slot"'}>${mv ? dot(mv.t) + `<span>${esc(mv.n)}</span>` : `<span>Move ${k + 1}</span>`}</button>`; }).join('')}</div></div>
      <div class="cfoot"><b>${esc(s.nat)}</b><span>${STATS.map((k, j) => `<span class="${tone(e.bs, s.sp, s.nat, j)}">${statVal(e.bs, s.sp, s.nat, j)}</span>`).join(' / ')}</span><span class="st ${st[0]}" title="${esc(st[1])}" role="img" aria-label="${esc(st[1])}">${ic(st[0] === 'ok' ? 'check' : 'warn')}</span></div>
      <button class="cx" data-del="${i}" title="Remove" aria-label="Remove">${ic('x')}</button></div>`;
  }).join('');
}

/* ---------- render: dock (ability, alignment, Stat Points) ---------- */
function renderDock() {
  const s = team[sel], el = $('#dock');
  el.classList.toggle('empty', !s);
  if (!s) { el.innerHTML = `Slot ${sel + 1} is empty. Click a Pokémon in the list: one click adds its most-used set.`; return; }
  const base = SP[s.s], e = shown(s), u = usageOf(s), bs = e.bs, al = AL[s.nat], up = al && al[1], dn = al && al[2], tot = spTotal(s.sp);
  const iss = issues(sel);
  const natOpt = D.aligns.map(([n, r, l]) => `<option value="${n}"${n === s.nat ? ' selected' : ''}>${n}${r ? ` (+${SLAB[STATS.indexOf(r)]} −${SLAB[STATS.indexOf(l)]})` : ' (neutral)'}</option>`).join('');
  // ability: a menu when the species has more than one, otherwise shown as fixed text
  const abs = base.ab.map(a => D.abilities[a]), curAb = s.ab && AB[s.ab], megaAb = e !== base && e.ab && e.ab.length ? D.abilities[e.ab[0]] : null;
  const abHtml = abs.length > 1
    ? `<label class="pick wide"><select data-absel aria-label="Ability">${abs.map(a => `<option value="${a.id}"${a.id === s.ab ? ' selected' : ''}>${esc(a.n)}</option>`).join('')}</select></label>`
    : `<div class="fixed">${curAb ? esc(curAb.n) : '<em>No ability</em>'}</div>`;
  // item: suggested items for this Pokémon first, then every category; only Mega Stones that fit (plus the held one)
  const heldBy = new Map(team.map((t, j) => t && j !== sel && t.item ? [t.item, SP[t.s].n] : null).filter(Boolean));
  const itOpt = it => `<option value="${it.id}"${it.id === s.item ? ' selected' : ''}>${esc(it.n)}${heldBy.has(it.id) ? ` (on ${esc(heldBy.get(it.id))})` : ''}</option>`;
  const okIt = it => it.cat !== 'Mega Stone' || stoneFits(it, base.id) || it.id === s.item;
  const sugg = (u.ui || []).map(([i]) => D.items[i]).filter(okIt).slice(0, 8);
  const cats = ['Mega Stone', 'Berry', 'Power Boost', 'Stat Boost', 'Defense', 'Recovery', 'Effect Extend', 'Consumable', 'Other', 'Held'];
  const byCat = cats.map(c => [c, D.items.filter(it => it.cat === c && okIt(it)).sort((a, b) => a.n.localeCompare(b.n))]).filter(([, l]) => l.length);
  const itHtml = `<label class="pick wide"><select data-itsel aria-label="Item"><option value="">(No item)</option>`
    + (sugg.length ? `<optgroup label="Common on ${esc(base.n)}">${sugg.map(itOpt).join('')}</optgroup>` : '')
    + byCat.map(([c, l]) => `<optgroup label="${esc(c)}">${l.map(itOpt).join('')}</optgroup>`).join('') + '</select></label>';
  const curIt = s.item && IT[s.item];
  let h = `<h2 class="dname">${esc(base.n)}</h2>
    <div class="lab"><span>Ability</span></div>${abHtml}
    ${curAb ? `<p class="ddesc">${esc(curAb.d)}</p>` : ''}${megaAb && megaAb.id !== s.ab ? `<p class="ddesc">After Mega Evolving: <b>${esc(megaAb.n)}</b> — ${esc(megaAb.d)}</p>` : ''}
    <div class="lab"><span>Item</span></div>${itHtml}
    ${curIt ? `<p class="ddesc">${esc(curIt.d)}</p>` : ''}${curIt && heldBy.has(curIt.id) ? `<p class="ddesc warnt">Item Clause: ${esc(heldBy.get(curIt.id))} already holds this.</p>` : ''}
    <div class="lab"><span>Stat Alignment</span></div><label class="pick wide"><select data-natsel aria-label="Stat Alignment">${natOpt}</select></label>
    <div class="lab"><span>Stat Points</span><span class="sptotal${tot > SP_TOTAL ? ' over' : ''}" id="sptot">${tot} / ${SP_TOTAL} SP</span></div><div class="sgrid">`;
  STATS.forEach((k, i) => {
    const cls = k === up ? ' up' : k === dn ? ' dn' : '';
    h += `<div class="scell"><div class="s1"><span class="sl${cls}" title="Base ${bs[i]}">${SLAB[i]}</span>
      ${i ? `<button class="tg up${k === up ? ' on' : ''}" data-up="${k}" title="Raise ${SLAB[i]} (×1.1)" aria-label="Raise ${SLAB[i]}" aria-pressed="${k === up}">${ic('up')}</button><button class="tg dn${k === dn ? ' on' : ''}" data-dn="${k}" title="Lower ${SLAB[i]} (×0.9)" aria-label="Lower ${SLAB[i]}" aria-pressed="${k === dn}">${ic('down')}</button>` : ''}
      <span class="base">base ${bs[i]}</span><span class="val ${tone(bs, s.sp, s.nat, i)}" data-val="${i}">${statVal(bs, s.sp, s.nat, i)}</span></div>
      <div class="s2"><button class="step" data-step="${i}" data-dir="-1" title="One point down. Double-click for 0." aria-label="${SLAB[i]} minus">−</button>
      <input type="range" min="0" max="${SP_MAX}" value="${s.sp[i]}" data-sp="${i}" aria-label="${SLAB[i]} Stat Points">
      <button class="step" data-step="${i}" data-dir="1" title="One point up. Double-click for the most allowed (max ${SP_MAX})." aria-label="${SLAB[i]} plus">+</button>
      <input type="number" min="0" max="${SP_MAX}" value="${s.sp[i]}" data-spn="${i}" aria-label="${SLAB[i]} Stat Points value"></div></div>`;
  });
  el.innerHTML = h + '</div>' + (iss.length ? `<div class="issues">${iss.map(x => `<div>${ic('warn')} ${esc(x)}</div>`).join('')}</div>` : '')
    + `<div class="lab"><span>Showdown paste</span><button class="lnk" data-copyset title="Copy this Pokémon only">Copy</button></div><pre class="setpaste" id="setpaste">${esc(slotPaste(s))}</pre>`;
}
// after a stat-point edit: update issues and the paste in place, so the box the user clicked next is not rebuilt under them
function refreshDockText() {
  const s = team[sel]; if (!s) return;
  updateStatsDom();
  const iss = issues(sel), old = $('#dock .issues');
  const html = iss.length ? `<div class="issues">${iss.map(x => `<div>${ic('warn')} ${esc(x)}</div>`).join('')}</div>` : '';
  if (old) old.outerHTML = html; else if (html) $('#dock [data-copyset]').closest('.lab').insertAdjacentHTML('beforebegin', html);
}
function updateStatsDom() {
  const s = team[sel]; if (!s) return;
  const bs = shown(s).bs, tot = spTotal(s.sp);
  STATS.forEach((k, i) => {
    $(`[data-sp="${i}"]`).value = s.sp[i];
    const n = $(`[data-spn="${i}"]`); if (document.activeElement !== n) n.value = s.sp[i];
    const v = $(`[data-val="${i}"]`); v.textContent = statVal(bs, s.sp, s.nat, i); v.className = 'val ' + tone(bs, s.sp, s.nat, i);
  });
  $('#setpaste').textContent = slotPaste(s);
  const t = $('#sptot'); t.textContent = `${tot} / ${SP_TOTAL} SP`; t.classList.toggle('over', tot > SP_TOTAL);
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

/* ---------- lists: Pokémon picker, or moves + items side by side ---------- */
const panel = p => $(`.panel[data-p="${p}"]`);
const gridOf = p => $('.grid', panel(p));
const opt = (opts, cur) => opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('');
const sel_ = (label, k, opts, cur) => `<label class="pick"><span>${label}</span><select data-k="${k}">${opt(opts, cur)}</select></label>`;
const chk = (label, k, on) => `<label class="chk"><input type="checkbox" data-k="${k}"${on ? ' checked' : ''}>${label}</label>`;
const TYPEOPT = [['', 'All']].concat(TYPES.map(t => [t, t[0].toUpperCase() + t.slice(1)]));
function bootTools() {
  const q = '<input type="search" class="q" placeholder="Filter (just type)" aria-label="Filter">';
  let v = view.pokemon;
  $('.ptools', panel('pokemon')).innerHTML = q + sel_('Sort', 'sort', [['name', 'A–Z'], ['usage', 'Usage'], ['type', 'Type'], ['dex', 'Dex'], ['bst', 'BST'], ['hp', 'HP'], ['atk', 'Atk'], ['def', 'Def'], ['spa', 'SpA'], ['spd', 'SpD'], ['spe', 'Spe']], v.sort)
    + sel_('Group', 'group', [['none', 'None'], ['type', 'Type']], v.group) + sel_('Type', 'type', TYPEOPT, v.type) + chk('Megas', 'megas', v.megas) + chk('Hide team', 'hideTeam', v.hideTeam);
  v = view.moves;
  $('.ptools', panel('moves')).innerHTML = q + sel_('Sort', 'sort', [['usage', 'Usage'], ['name', 'A–Z'], ['type', 'Type'], ['cat', 'Category'], ['bp', 'Power'], ['acc', 'Accuracy'], ['pr', 'Priority']], v.sort)
    + sel_('Group', 'group', [['none', 'None'], ['type', 'Type'], ['cat', 'Category']], v.group)
    + sel_('Category', 'cat', [['', 'All'], ['p', 'Physical'], ['s', 'Special'], ['t', 'Status']], v.cat) + sel_('Type', 'type', TYPEOPT, v.type);
  v = view.items;
  $('.ptools', panel('items')).innerHTML = q.replace('Filter (just type)', 'Filter') + sel_('Sort', 'sort', [['usage', 'Usage'], ['name', 'A–Z']], v.sort)
    + sel_('Group', 'group', [['none', 'None'], ['cat', 'Category']], v.group) + chk('All Mega Stones', 'stones', v.stones);
  for (const p of ['pokemon', 'moves', 'items']) { $('.ptools', panel(p)).insertAdjacentHTML('beforeend', `<button class="clr" data-clear title="Clear the filter and reset sort, group and options to their defaults">${ic('x')}Clear</button>`); syncClear(p); }
}
const isDefault = p => JSON.stringify(view[p]) === JSON.stringify(VIEW0[p]);
const syncClear = p => { const b = $('[data-clear]', panel(p)); if (b) b.disabled = isDefault(p); };
function clearView(p) {
  view[p] = JSON.parse(JSON.stringify(VIEW0[p]));
  const t = $('.ptools', panel(p));
  t.querySelectorAll('[data-k]').forEach(el => { if (el.type === 'checkbox') el.checked = !!view[p][el.dataset.k]; else el.value = view[p][el.dataset.k]; });
  $('.q', t).value = '';
}
function grouped(list, keyFn, order) {
  const g = new Map();
  for (const x of list) for (const k of [].concat(keyFn(x))) { if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  const keys = [...g.keys()].sort((a, b) => order ? order.indexOf(a) - order.indexOf(b) : String(a).localeCompare(String(b)));
  return keys.map(k => [k, g.get(k)]);
}
const matchQ = (n, q) => !q || toid(n).includes(toid(q));
const groups = (gs, cls, tile, label) => gs.map(([k, l]) => `<div class="grp"><h4>${label(k)} · ${l.length}</h4><div class="tiles ${cls}">${l.map(tile).join('')}</div></div>`).join('');
const cap = s => s[0].toUpperCase() + s.slice(1);
/* rich tooltips: elements carry data-tip="kind:id" (m move, p Pokémon, i item, a ability) and optional data-hint;
   any other title="" is shown in the same styled box */
const TGN = { normal: 'One adjacent Pokémon', any: 'Any one Pokémon', adjacentFoe: 'One adjacent foe', adjacentAlly: 'One adjacent ally',
  adjacentAllyOrSelf: 'User or an adjacent ally', self: 'User', allAdjacentFoes: 'Both adjacent foes', allAdjacent: 'All adjacent Pokémon',
  all: 'Whole field', allySide: "User's side", foeSide: "Foes' side", allies: 'User and allies', allyTeam: "User's team",
  randomNormal: 'A random adjacent foe', scripted: 'Depends on the last hit taken' };
const SPREAD = new Set(['allAdjacentFoes', 'allAdjacent']);
const FLAGN = { contact: 'Contact', sound: 'Sound', punch: 'Punch', bite: 'Bite', slicing: 'Slicing', pulse: 'Pulse', bullet: 'Ball/bomb', wind: 'Wind', powder: 'Powder', heal: 'Healing', dance: 'Dance', charge: 'Charges first', recharge: 'Must recharge' };
const chipT = t => `<span class="chip t-${t}">${cap(t)}</span>`;
const sgn = n => (n > 0 ? '+' : '') + n;
const TIP = {
  m: m => `<div class="tt-h">${dot(m.t)}<b>${esc(m.n)}</b></div>
    <div class="tt-chips">${chipT(m.t)}<span class="chip cat-${m.c}">${CATN[m.c]}</span>${SPREAD.has(m.tg) ? '<span class="chip spread">Spread</span>' : ''}</div>
    <div class="tt-nums"><div><small>Power</small><b>${m.c === 't' ? '—' : m.bp > 0 ? m.bp : 'Varies'}</b></div>
      <div><small>Accuracy</small><b>${m.acc ? m.acc + '%' : 'Never misses'}</b></div>
      <div><small>Priority</small><b class="${m.pr > 0 ? 'pos' : m.pr < 0 ? 'neg' : ''}">${sgn(m.pr)}</b></div></div>
    <p>${esc(m.d)}</p>
    <div class="tt-foot">${TGN[m.tg] ? `<span><small>Target</small> ${TGN[m.tg]}</span>` : ''}${(m.f || []).map(f => FLAGN[f]).filter(Boolean).map(f => `<span class="flag">${f}</span>`).join('')}</div>`,
  p: e => { const bst = e.bs.reduce((a, b) => a + b, 0);
    return `<div class="tt-h"><span class="spr s40" style="${sprStyle(e)}"></span><div><b>${esc(e.n)}</b><div class="tt-chips">${e.t.map(chipT).join('')}</div></div></div>
    <div class="tt-abs">${(e.ab || []).map(a => D.abilities[a]).map(a => `<div><b>${esc(a.n)}</b> <span>${esc(a.d)}</span></div>`).join('')}</div>
    <div class="tt-bars">${SLAB.map((l, i) => `<small>${l}</small><b>${e.bs[i]}</b><i><i style="width:${Math.min(100, e.bs[i] / 1.8)}%;background:${barCol(e.bs[i])}"></i></i>`).join('')}
      <small>BST</small><b>${bst}</b><span></span></div>`; },
  i: it => `<div class="tt-h"><span class="ico s28" style="${icoStyle(it)}"></span><b>${esc(it.n)}</b></div>
    <div class="tt-chips"><span class="chip">${esc(it.cat)}</span></div><p>${esc(it.d)}</p>`,
  a: a => `<div class="tt-h"><b>${esc(a.n)}</b></div><div class="tt-chips"><span class="chip">Ability</span></div><p>${esc(a.d)}</p>`,
};
const barCol = v => v < 50 ? '#f3444a' : v < 70 ? '#ff7f0f' : v < 90 ? '#ffdd57' : v < 110 ? '#a0e515' : v < 130 ? '#23cd5e' : '#00c2b8';
const TIPSRC = { m: id => MV[id], p: id => SP[id], i: id => IT[id], a: id => AB[id] };
function tipHTML(el) {
  let h = '';
  if (el.dataset.tip) { const [k, id] = el.dataset.tip.split(':'), o = TIPSRC[k](id); if (o) h = TIP[k](o); }
  else if (el.dataset.tt) h = `<div class="tt-plain">${esc(el.dataset.tt)}</div>`;
  if (el.dataset.note) h += `<div class="tt-note">${esc(el.dataset.note)}</div>`;
  if (el.dataset.hint) h += `<div class="tt-hint">${esc(el.dataset.hint)}</div>`;
  return h;
}
function initTips() {
  const box = document.createElement('div'); box.className = 'tt'; box.setAttribute('role', 'tooltip'); box.hidden = true; document.body.append(box);
  let cur = null, timer = 0;
  const hide = () => { clearTimeout(timer); cur = null; box.hidden = true; };
  const place = el => {
    const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, m = 8;
    let x = Math.min(Math.max(m, r.left), innerWidth - w - m), y = r.bottom + 6;
    if (y + h > innerHeight - m) y = Math.max(m, r.top - h - 6);
    box.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  };
  const show = el => { const h = tipHTML(el); if (!h || !el.isConnected) return hide(); box.innerHTML = h; box.hidden = false; place(el); };
  const target = t => { const el = t.closest && t.closest('[data-tip],[title],[data-tt]'); if (!el) return null;
    if (el.hasAttribute('title')) {   // take over native titles so only the styled box shows
      const t2 = el.getAttribute('title'); el.removeAttribute('title'); if (t2) el.dataset.tt = t2;
      if (t2 && !el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', t2); }
    return el; };
  const enter = (el, delay) => { if (el === cur) return; clearTimeout(timer); cur = el; if (!el) return hide();
    if (!delay || !box.hidden) show(el); else timer = setTimeout(() => cur === el && show(el), delay); };
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; enter(target(e.target), 0); });
  document.addEventListener('pointerout', e => { if (cur && !cur.contains(e.relatedTarget)) { const nx = e.relatedTarget && target(e.relatedTarget); if (!nx) hide(); } });
  document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) enter(target(e.target), 0); });
  document.addEventListener('focusout', hide);
  ['pointerdown', 'scroll', 'wheel', 'resize'].forEach(ev => addEventListener(ev, hide, true));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
}
// stat-point boxes: focusing one (click or Tab) selects its number so typing replaces it
function initSelectOnFocus() {
  let fresh = null;
  document.addEventListener('focusin', e => { if (e.target.matches('input[data-spn]')) { fresh = e.target; e.target.select(); } });
  document.addEventListener('mouseup', e => { if (e.target === fresh) { e.preventDefault(); } fresh = null; });   // keep the click from dropping the selection
}

function renderPokemon() {
  const v = view.pokemon, cur = team[sel];
  const onTeam = new Set(team.filter(Boolean).map(t => SP[t.s].dex));
  const list = D.species.filter(e => (v.megas || !e.base) && matchQ(e.n, v.q) && (!v.type || e.t.includes(v.type)) && (!v.hideTeam || !onTeam.has(e.dex)));
  const si = STATS.indexOf(v.sort);
  const key = v.sort === 'usage' ? e => -(e.u || 0) : v.sort === 'dex' ? e => e.dex : v.sort === 'bst' ? e => -e.bs.reduce((a, b) => a + b, 0)
    : v.sort === 'type' ? e => TYPES.indexOf(e.t[0]) * 20 + (e.t[1] ? TYPES.indexOf(e.t[1]) + 1 : 0) : si >= 0 ? e => -e.bs[si] : null;
  const d = v.dir || 1;
  list.sort((a, b) => (key ? d * (key(a) - key(b)) : 0) || (v.sort === 'name' ? d : 1) * a.n.localeCompare(b.n));
  const bst = e => e.bs.reduce((a, b) => a + b);
  const sc = pkCol(), ci = STATS.indexOf(sc);
  const val = e => sc === 'dex' ? `#${e.dex}` : ci >= 0 ? e.bs[ci] : bst(e);
  const tile = e => {
    const on = cur && (cur.s === e.id || (e.base && cur.s === e.base && megaOf(cur) === e));
    return `<button tabindex="-1" class="row${on ? ' on' : ''}${onTeam.has(e.dex) && !on ? ' dim' : ''}" data-pk="${e.id}" data-tip="p:${e.id}">
      <span class="spr s24" style="${sprStyle(e)}"></span><span class="nm">${esc(e.base ? SP[e.base].n : e.n)}${e.base ? `<small class="pr">${esc(e.n.slice(SP[e.base].n.length + 1).replace(/-/g, ' '))}</small>` : ''}</span>
      <span class="tps">${e.t.map(dot).join('')}</span><span class="num">${val(e)}</span><span></span></button>`;
  };
  gridOf('pokemon').innerHTML = !list.length ? '<div class="none">No Pokémon match.</div>'
    : v.group === 'type' ? groups(grouped(list, e => e.t, TYPES), 'pk', tile, cap) : `<div class="tiles pk">${list.map(tile).join('')}</div>`;
  $('.sub', panel('pokemon')).textContent = `for slot ${sel + 1}`;
  layout('pokemon');
}
function renderMoves() {
  const s = team[sel], v = view.moves; if (!s) return;
  const u = usageOf(s), uses = Object.fromEntries((u.um || []).map(([m, p]) => [m, p]));
  const chosen = new Set(s.moves.filter(Boolean));
  const list = SP[s.s].ls.map(i => D.moves[i]).filter(m => matchQ(m.n, v.q) && (!v.type || v.type === m.t) && (!v.cat || m.c === v.cat));
  const keyf = { usage: m => -(uses[m.i] || 0), name: () => 0, type: m => TYPES.indexOf(m.t), cat: m => 'pst'.indexOf(m.c),
    bp: m => -(m.bp < 0 ? 0.5 : m.bp), acc: m => -(m.acc || 101), pr: m => -m.pr }[v.sort] || (() => 0);
  const d = v.dir || 1;   // 1 = natural order (A–Z, highest first); -1 = reversed by a second header click
  list.sort((a, b) => d * (keyf(a) - keyf(b)) || (v.sort === 'name' ? d : 1) * a.n.localeCompare(b.n));
  const tile = m => { const p = uses[m.i];
    return `<button tabindex="-1" class="row${chosen.has(m.id) ? ' on' : ''}${p ? '' : ' unused'}" data-mv="${m.id}" data-tip="m:${m.id}">${dot(m.t)}<span class="nm">${esc(m.n)}${m.pr ? `<small class="pr">${m.pr > 0 ? '+' : ''}${m.pr}</small>` : ''}</span>
      <span class="ct tyn">${cap(m.t)}</span><span class="ct">${m.c === 't' ? 'Status' : CATN[m.c].slice(0, 4)}</span><span class="num${m.bp ? '' : ' z'}">${m.bp > 0 ? m.bp : m.bp < 0 ? 'var' : '—'}</span><span class="num${m.acc ? '' : ' z'}">${m.acc ? m.acc : '—'}</span></button>`; };
  gridOf('moves').innerHTML = !list.length ? '<div class="none">No moves match.</div>'
    : v.group === 'type' ? groups(grouped(list, m => m.t, TYPES), 'mv', tile, cap)
    : v.group === 'cat' ? groups(grouped(list, m => m.c, ['p', 's', 't']), 'mv', tile, k => CATN[k])
    : `<div class="tiles mv">${list.map(tile).join('')}</div>`;
  $('.sub', panel('moves')).textContent = moveTarget != null ? `next click replaces ${s.moves[moveTarget] ? MV[s.moves[moveTarget]].n : 'move ' + (moveTarget + 1)}` : '';
  layout('moves');
}
function renderItems() {
  const s = team[sel], v = view.items; if (!s) return;
  const u = usageOf(s), uses = u.ui ? Object.fromEntries(u.ui.map(([i, p]) => [i, p])) : null;
  const held = new Map(team.map((t, i) => t && i !== sel && t.item ? [t.item, i] : null).filter(Boolean));
  const list = D.items.filter(it => matchQ(it.n, v.q) && (it.cat !== 'Mega Stone' || v.stones || stoneFits(it, s.s) || v.q));
  const sc = it => uses ? (uses[it.i] || 0) * 1000 + it.u : it.u;
  list.sort((a, b) => (v.sort === 'usage' ? sc(b) - sc(a) : 0) || a.n.localeCompare(b.n));
  const tile = it => { const p = uses ? uses[it.i] : null, h = held.get(it.id);
    return `<button tabindex="-1" class="row${s.item === it.id ? ' on' : ''}${h != null ? ' dim' : ''}${uses && !p ? ' unused' : ''}" data-it="${it.id}" data-tip="i:${it.id}"${h != null ? ` data-note="Already held by ${esc(SP[team[h].s].n)} (Item Clause)"` : ''}>
      <span class="ico s28" style="${icoStyle(it)}"></span><span class="nm">${esc(it.n)}${h != null ? `<small class="pr">on ${esc(SP[team[h].s].n)}</small>` : ''}</span></button>`; };
  const order = ['Mega Stone', 'Berry', 'Power Boost', 'Stat Boost', 'Defense', 'Recovery', 'Effect Extend', 'Consumable', 'Other', 'Held'];
  gridOf('items').innerHTML = !list.length ? '<div class="none">No items match.</div>'
    : v.group === 'cat' ? groups(grouped(list, it => it.cat, order), 'it', tile, esc) : `<div class="tiles it">${list.map(tile).join('')}</div>`;
  layout('items');
}

/* columns are sized to fit the panel exactly; rows stretch to fill its height; extra columns page sideways */
// all three lists share one column grid (so columns start at the same place); items fit two per column
const COL = 300, CG = 28, ROWH = 28;
// clickable move-table headers: first click sorts by that column, a second click reverses it
const ASC = new Set(['name', 'type', 'cat', 'dex']);
const isUp = (v, k) => ASC.has(k) === ((v.dir || 1) === 1);
const hs = (p, label, k, cls, extra) => { const v = view[p], on = v.sort === k, up = on && isUp(v, k);
  return `<button class="hs ${cls}${on ? ' on' : ''}" data-hsort="${k}" aria-sort="${on ? (up ? 'ascending' : 'descending') : 'none'}" title="${on ? 'Click to reverse' : 'Sort by ' + label}${extra ? '\n' + extra : ''}">${label}${on ? `<i>${up ? '▴' : '▾'}</i>` : ''}</button>`; };
// the Pokémon list's number column shows the stat being sorted by, or the one picked in its header menu
const PKCOLS = [['bst', 'BST'], ['hp', 'HP'], ['atk', 'Atk'], ['def', 'Def'], ['spa', 'SpA'], ['spd', 'SpD'], ['spe', 'Spe'], ['dex', 'Dex']];
const pkCol = () => { const v = view.pokemon; return PKCOLS.some(([k]) => k === v.sort) ? v.sort : v.stat || 'bst'; };
const pkStatHead = () => { const v = view.pokemon, c = pkCol(), on = v.sort === c, up = on && isUp(v, c), lab = PKCOLS.find(([k]) => k === c)[1];
  return `<select class="hsel num${on ? ' on' : ''}" data-pkstat aria-label="Stat shown in this column" title="Pick the stat this column shows and sorts by">${opt(PKCOLS, c)}</select>`
    + `<button class="hs num${on ? ' on' : ''}" data-hsort="${c}" aria-sort="${on ? (up ? 'ascending' : 'descending') : 'none'}" aria-label="Sort by ${lab}" title="${on ? 'Click to reverse' : 'Sort by ' + lab}">${on ? (up ? '▴' : '▾') : '⇅'}</button>`; };
const HEAD = {
  pokemon: () => '<span></span>' + hs('pokemon', 'Pokémon', 'name', '') + hs('pokemon', 'Type', 'type', '') + pkStatHead(),
  moves: () => '<span></span>' + hs('moves', 'Move', 'name', '') + hs('moves', 'Type', 'type', 'tyn') + hs('moves', 'Cat', 'cat', '') + hs('moves', 'BP', 'bp', 'num') + hs('moves', 'Acc', 'acc', 'num', 'A dash means the move does not check accuracy.'),
  items: () => '<span></span><span>Item</span>',
};
function layout(p) {
  const el = panel(p); if (el.hidden) return;
  const g = gridOf(p), L = { cg: CG, rowh: ROWH }, W = g.clientWidth, H = g.clientHeight - (g.querySelector('.grp') ? 22 : 0);
  if (W < 10 || H < 10) return;
  const nb = Math.max(1, Math.floor((W + CG) / (COL + CG))), n = p === 'items' ? nb * 2 : nb;
  const colw = Math.floor((W - L.cg * (n - 1)) / n * 100) / 100;
  el.style.setProperty('--colw', colw + 'px'); el.style.setProperty('--cg', L.cg + 'px');
  el.style.setProperty('--rows', Math.max(1, Math.floor(H / L.rowh)));
  el._step = colw + L.cg; el._n = n;
  const r0 = $('.row', g); if (r0) r0.tabIndex = 0;   // one tab stop per list; arrow keys move between rows
  el.classList.toggle('roomy', colw >= 380);   // enough width to spell out move types
  // one header per column that actually holds rows (never above empty space)
  const ch = $('.colhead', el), rows = Math.max(1, Math.floor(H / L.rowh)),
    filled = Math.min(n, [...g.querySelectorAll('.tiles')].reduce((t, x) => t + Math.ceil(x.childElementCount / rows), 0));
  const hh = HEAD[p](), key = filled + hh;
  if (ch._k !== key) { ch._k = key; ch.innerHTML = Array(filled).fill(`<div>${hh}</div>`).join(''); }
  updatePager(p);
}
function pageInfo(p) {
  const el = panel(p), g = gridOf(p), pw = (el._n || 1) * (el._step || g.clientWidth || 1);
  const max = Math.max(0, g.scrollWidth - g.clientWidth);
  const pages = max > 1 ? Math.ceil(max / pw - 0.01) + 1 : 1;
  const atEnd = g.scrollLeft >= max - 1;
  const page = atEnd ? pages : Math.min(pages, Math.round(g.scrollLeft / pw) + 1);
  return { g, pw, max, pages, page, atEnd };
}
function updatePager(p) {
  const el = panel(p), { g, max, pages, page, atEnd } = pageInfo(p);
  $('.pgn', el).textContent = `${page} / ${pages}`;
  el.querySelectorAll('[data-pg="first"],[data-pg="prev"]').forEach(b => b.disabled = g.scrollLeft <= 0);
  el.querySelectorAll('[data-pg="last"],[data-pg="next"]').forEach(b => b.disabled = max <= 1 || atEnd);
}
function flip(p, dir) {
  const { g, pw, max, page } = pageInfo(p);
  g.scrollLeft = dir === 'first' ? 0 : dir === 'last' ? max : Math.min(max, Math.max(0, (page - 1 + dir) * pw));
  updatePager(p);
}
const mainPanel = () => mode;

const RENDER = { pokemon: () => renderPokemon(), moves: () => renderMoves(), items: () => renderItems() };
function renderLists() {
  if (!team[sel]) mode = 'pokemon';
  ['pokemon', 'moves', 'items'].forEach(p => { panel(p).hidden = p !== mode; });
  document.querySelectorAll('.modes [data-mode]').forEach(b => { b.disabled = !team[sel] && b.dataset.mode !== 'pokemon'; });
  RENDER[mode]();
}
function render() { renderTeam(); renderLists(); renderDock(); save(); }
const keepScroll = (p, fn) => { const g = gridOf(p), l = g.scrollLeft; fn(); g.scrollLeft = l; updatePager(p); };
const resetScroll = () => document.querySelectorAll('.grid').forEach(g => { g.scrollLeft = 0; });

/* ---------- actions ---------- */
function selectSlot(i, m) {
  sel = i; moveTarget = null;
  mode = team[i] ? (m || (mode === 'pokemon' ? 'moves' : mode)) : 'pokemon';
  resetScroll(); render();
}
function pickPokemon(id) {
  const old = team[sel]; snap();
  team[sel] = newSlot(SP[id]);
  view.pokemon.q = ''; $('.q', panel('pokemon')).value = '';
  if (old) { selectSlot(sel, 'moves'); return toast(`Replaced ${SP[old.s].n} with ${SP[team[sel].s].n}`, true); }
  // filling an empty slot: move straight on to the next empty one, so a full team is six clicks
  const nxt = team.findIndex(x => !x);
  if (nxt < 0) return selectSlot(sel, 'moves');
  sel = nxt; moveTarget = null; mode = 'pokemon';
  renderTeam(); keepScroll('pokemon', renderPokemon); renderDock(); save();
}
// One click swaps a move in: it fills an empty slot, else the slot chosen on the card, else it
// replaces the least-used move that you did not pick yourself (your oldest pick if you picked all four).
function pickMove(id) {
  const s = team[sel]; if (!s) return;
  snap(); let msg = '';
  s.pin = (s.pin || []).filter(m => s.moves.includes(m));
  const at = s.moves.indexOf(id);
  if (at >= 0) { s.moves[at] = null; s.pin = s.pin.filter(m => m !== id); msg = `Removed ${MV[id].n}`; }
  else {
    let slot = moveTarget != null ? moveTarget : s.moves.indexOf(null);
    if (slot < 0) {
      const u = usageOf(s), uses = Object.fromEntries((u.um || []).map(([m, p]) => [D.moves[m].id, p]));
      const c = s.moves.map((m, i) => ({ i, p: uses[m] || 0, pin: s.pin.indexOf(m) }));
      const free = c.filter(x => x.pin < 0);
      slot = (free.length ? free.sort((a, b) => a.p - b.p || b.i - a.i) : c.sort((a, b) => a.pin - b.pin))[0].i;
    }
    if (s.moves[slot]) msg = `Replaced ${MV[s.moves[slot]].n} with ${MV[id].n}`;
    s.pin = s.pin.filter(m => m !== s.moves[slot]); s.moves[slot] = id; s.pin.push(id);
  }
  moveTarget = null;
  renderTeam(); keepScroll('moves', renderMoves); renderDock(); save();
  if (msg) toast(msg, true);
}
function pickItem(id) {
  const s = team[sel]; if (!s) return;
  snap();
  s.item = s.item === id ? null : id;      // clicking the held item again removes it
  renderTeam(); keepScroll('items', renderItems); renderDock(); save();
}
function toast(msg, undoable) {
  const t = $('#toast');
  t.innerHTML = esc(msg) + (undoable ? '<button id="toast-undo">Undo</button>' : '');
  t.classList.toggle('act', !!undoable); t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), undoable ? 6000 : 1400);
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(msg);
}

/* ---------- events ---------- */
function bind() {
  // team rail: click to select, drag to reorder
  let drag = null, justDragged = false;
  const rail = $('#team');
  rail.addEventListener('pointerdown', e => {
    const el = e.target.closest('.card[data-slot]');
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
    const t = over && over.closest('.card[data-slot]');
    document.querySelectorAll('.card.drop').forEach(x => x.classList.remove('drop'));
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
      const selObj = team[sel]; snap();
      const [x] = team.splice(d.from, 1); team.splice(d.to, 0, x);
      sel = selObj ? team.indexOf(selObj) : d.to;   // selection follows its Pokémon
      render();
    } else renderTeam();
  });
  rail.addEventListener('click', e => {
    if (justDragged) return;
    const card = e.target.closest('[data-slot]'); if (!card) return;
    const i = +card.dataset.slot;
    if (e.target.closest('[data-del]')) { const n = team[i] && SP[team[i].s].n; snap(); team[i] = null; selectSlot(i); if (n) toast(`Removed ${n}`, true); return; }
    if (e.target.closest('[data-chg]')) return selectSlot(i, mode === 'pokemon' && sel === i ? 'moves' : 'pokemon');
    if (e.target.closest('[data-go]') && team[i]) return selectSlot(i, 'items');
    if (e.target.closest('[data-abn]') && team[i]) {   // only switch to the next ability: no selecting, no list change
      const ids = SP[team[i].s].ab.map(a => D.abilities[a].id); snap();
      if (ids.length) team[i].ab = ids[(ids.indexOf(team[i].ab) + 1) % ids.length];
      renderTeam(); if (i === sel) renderDock(); save(); return;
    }
    const cm = e.target.closest('[data-cm]');
    if (cm && team[i]) { const k = +cm.dataset.cm, same = sel === i && mode === 'moves' && moveTarget === k; selectSlot(i, 'moves'); moveTarget = same ? null : k; renderTeam(); renderMoves(); return; }
    selectSlot(i);
  });
  rail.addEventListener('keydown', e => {
    if (!e.target.matches('.card') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); const i = +e.target.dataset.slot; selectSlot(i);
    const c = $(`.card[data-slot="${i}"]`); if (c) c.focus();
  });
  rail.addEventListener('contextmenu', e => {
    const cm = e.target.closest('[data-cm]'), card = e.target.closest('[data-slot]'); if (!cm || !card || !team[+card.dataset.slot]) return;
    e.preventDefault(); snap(); team[+card.dataset.slot].moves[+cm.dataset.cm] = null; selectSlot(+card.dataset.slot, 'moves');
  });

  // lists: tiles, pagers, toolbars
  const lists = $('#lists');
  lists.addEventListener('click', e => {
    const p = e.target.closest('.panel'); if (!p) return;
    if (e.target.closest('[data-clear]')) { clearView(p.dataset.p); rerender(p.dataset.p); $('.q', p).focus(); return; }
    const hsb = e.target.closest('[data-hsort]');
    if (hsb) { const v = view[p.dataset.p], k = hsb.dataset.hsort; v.dir = v.sort === k ? -(v.dir || 1) : 1; v.sort = k;
      const sl = $('select[data-k="sort"]', p); if (sl) sl.value = k; rerender(p.dataset.p); return; }
    const pg = e.target.closest('[data-pg]');
    if (pg) return flip(p.dataset.p, isNaN(+pg.dataset.pg) ? pg.dataset.pg : +pg.dataset.pg);
    const md = e.target.closest('[data-mode]');
    if (md) return selectSlot(sel, md.dataset.mode);
    const t = e.target.closest('[data-pk],[data-mv],[data-it]'); if (!t) return;
    const kb = e.detail === 0, key = t.dataset.pk ? `[data-pk="${t.dataset.pk}"]` : t.dataset.mv ? `[data-mv="${t.dataset.mv}"]` : `[data-it="${t.dataset.it}"]`;
    if (t.dataset.pk) pickPokemon(t.dataset.pk);
    else if (t.dataset.mv) pickMove(t.dataset.mv);
    else pickItem(t.dataset.it);
    if (kb) { const r = $(`.panel:not([hidden]) .grid ${key}`) || $('.panel:not([hidden]) .grid .row'); if (r) r.focus(); }   // keyboard users keep their place
  });
  lists.addEventListener('keydown', e => {
    const r = e.target.closest('.grid .row'); if (!r) return;
    const d = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 'c', ArrowLeft: 'c' }[e.key]; if (!d) return;
    const p = r.closest('.panel'), rows = [...p.querySelectorAll('.grid .row')];
    const per = parseInt(getComputedStyle(p).getPropertyValue('--rows')) || 1;
    const to = rows[rows.indexOf(r) + (d === 'c' ? (e.key === 'ArrowRight' ? per : -per) : d)];
    e.preventDefault(); if (to) to.focus();
  });
  const rerender = p => { gridOf(p).scrollLeft = 0; RENDER[p](); syncClear(p); };
  lists.addEventListener('change', e => {
    if (e.target.dataset.pkstat != null) { const v = view.pokemon, c = e.target.value; v.stat = c; v.sort = c; v.dir = 1;
      const sl = $('select[data-k="sort"]', panel('pokemon')); if (sl) sl.value = c; rerender('pokemon'); return; }
    const p = e.target.closest('.panel'), k = e.target.dataset.k; if (!p || !k) return;
    view[p.dataset.p][k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (k === 'sort') view[p.dataset.p].dir = 1; rerender(p.dataset.p);
  });
  lists.addEventListener('input', e => {
    if (!e.target.classList.contains('q')) return;
    const p = e.target.closest('.panel').dataset.p; view[p].q = e.target.value; rerender(p);
  });
  lists.addEventListener('keydown', e => {
    if (!e.target.classList.contains('q')) return;
    const p = e.target.closest('.panel');
    if (e.key === 'Enter') { const f = $('.grid .row:not(.dim)', p) || $('.grid .row', p); if (f) f.click(); }
    if (e.key === 'Escape') { view[p.dataset.p].q = ''; e.target.value = ''; e.target.blur(); rerender(p.dataset.p); }
  });
  document.querySelectorAll('.panel').forEach(el => {
    const p = el.dataset.p, g = gridOf(p);
    let acc = 0, last = 0;
    el.addEventListener('wheel', e => {   // the wheel turns whole pages, anywhere over the list panel
      if (e.ctrlKey || e.target.closest('select, input')) return;
      e.preventDefault();
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY), now = Date.now();
      if (now - last > 400) acc = 0;
      acc += d * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1);
      if (Math.abs(acc) >= 20 && now - last > 140) { flip(p, acc > 0 ? 1 : -1); acc = 0; last = now; }
    }, { passive: false });
    g.addEventListener('scroll', () => requestAnimationFrame(() => updatePager(p)), { passive: true });
    let rz; new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => layout(p)); }).observe(g);
  });

  // dock: ability, alignment, Stat Points
  const dock = $('#dock');
  dock.addEventListener('click', e => {
    const s = team[sel]; if (!s) return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.copyset != null) return copy(slotPaste(s), 'Set copied');
    if (t.dataset.up || t.dataset.dn || t.dataset.step != null) snap();
    if (t.dataset.up) setAlign('up', t.dataset.up);
    else if (t.dataset.dn) setAlign('dn', t.dataset.dn);
    else if (t.dataset.step != null) {
      // single click = one point; double-click (second click of a pair) = all the way
      const i = +t.dataset.step, dir = +t.dataset.dir, room = SP_TOTAL - (spTotal(s.sp) - s.sp[i]);
      const v = e.detail >= 2 ? (dir < 0 ? 0 : SP_MAX) : s.sp[i] + dir;
      const was = s.sp[i];
      s.sp[i] = Math.max(0, Math.min(SP_MAX, room, v));
      if (dir > 0 && s.sp[i] === was) toast(was >= SP_MAX ? `${SLAB[i]} is at the ${SP_MAX}-point maximum` : `All ${SP_TOTAL} Stat Points are used`);
    } else return;
    const key = t.dataset.step != null ? `[data-step="${t.dataset.step}"][data-dir="${t.dataset.dir}"]` : null;
    renderTeam(); renderDock(); save();
    if (key) { const b = $(key, dock); if (b) b.focus({ preventScroll: true }); }
  });
  dock.addEventListener('input', e => {
    const s = team[sel]; if (!s) return;
    const k = e.target.dataset.sp ?? e.target.dataset.spn; if (k == null) return;
    if (!e.target._snapped) { snap(); e.target._snapped = true; }
    let v = Math.max(0, Math.min(SP_MAX, parseInt(e.target.value, 10) || 0));
    v = Math.min(v, SP_TOTAL - (spTotal(s.sp) - s.sp[k]));
    s.sp[k] = Math.max(0, v);
    updateStatsDom();
  });
  dock.addEventListener('change', e => {
    const s = team[sel];
    if (s && e.target.dataset.absel != null) { snap(); s.ab = e.target.value; renderTeam(); renderDock(); save(); return; }
    if (s && e.target.dataset.itsel != null) { snap(); s.item = e.target.value || null; renderTeam(); if (mode === 'items') keepScroll('items', renderItems); renderDock(); save(); return; }
  });
  dock.addEventListener('change', e => { if (e.target.dataset.natsel != null && team[sel] && AL[e.target.value]) { snap(); team[sel].nat = e.target.value; renderTeam(); renderDock(); save(); return; } if (e.target.dataset.sp != null || e.target.dataset.spn != null) { renderTeam(); refreshDockText(); save(); } });

  // keyboard: 1-6 select a slot, typing filters, PageUp/PageDown/Home/End turn pages
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.matches('input, textarea') && !$('dialog[open]')) { e.preventDefault(); return undo(); }
    if (e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return;
    const inField = e.target.matches('input, textarea, select'), p = mainPanel();
    if (e.key === 'PageDown') { e.preventDefault(); return flip(p, 1); }
    if (e.key === 'PageUp') { e.preventDefault(); return flip(p, -1); }
    if (inField) return;
    if (e.key === 'Home') { e.preventDefault(); return flip(p, 'first'); }
    if (e.key === 'End') { e.preventDefault(); return flip(p, 'last'); }
    if (/^[1-6]$/.test(e.key)) { selectSlot(+e.key - 1); e.preventDefault(); return; }
    if (e.key.length === 1 && /\S/.test(e.key)) { const q = $('.q', panel(p)); q.focus(); q.value = ''; view[p].q = ''; }
  });

  $('#btn-teams').onclick = () => { $('#team-name').value = teamName; renderSaved(); $('#dlg-teams').showModal(); };
  $('#team-save').onclick = saveTeam;
  $('#team-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveTeam(); } });
  $('#team-list').addEventListener('click', e => {
    const l = loadSaved(), rm = e.target.closest('[data-rm]'), ld = e.target.closest('[data-load]');
    if (rm) { const t = l[+rm.dataset.rm]; if (!t || !confirm(`Delete “${t.name}”?`)) return; l.splice(+rm.dataset.rm, 1); storeSaved(l); renderSaved(); return; }
    if (!ld) return;
    const t = l[+ld.dataset.load]; if (!t) return;
    snap();
    const mons = importPaste(t.paste);
    team = [...mons, ...Array(6 - mons.length).fill(null)];
    setName(t.name); $('#dlg-teams').close(); selectSlot(0); toast(`Loaded “${t.name}”`, true);
  });
  $('#btn-copy').onclick = () => copy(teamPaste(), 'Paste copied');
  $('#btn-link').onclick = () => { const url = location.href.split('#')[0] + '#t=' + b64u(teamPaste()); copy(url, 'Link copied'); };
  $('#btn-new').onclick = () => { const had = team.some(Boolean); snap(); team = [null, null, null, null, null, null]; setName(''); selectSlot(0); if (had) toast('Team cleared', true); };
  $('#toast').addEventListener('click', e => { if (e.target.id === 'toast-undo') undo(); });
  $('#btn-import').onclick = () => { $('#import-text').value = ''; $('#dlg-import').showModal(); };
  $('#dlg-import').addEventListener('close', () => {
    if ($('#dlg-import').returnValue !== 'ok') return;
    const t = importPaste($('#import-text').value);
    if (!t.length) return toast('Nothing recognised');
    snap();
    team = [...t, ...Array(6 - t.length).fill(null)];
    selectSlot(0); toast(`Imported ${t.length} Pokémon`, true);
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
  $('#ver').title = `Champions VGC Reg ${D.format} · suggested sets from ${D.stats}\nSite version (build number · date)`;
  const h = location.hash.match(/^#t=(.+)/);
  if (h) { try { const t = importPaste(unb64u(h[1])); if (t.length) team = [...t, ...Array(6 - t.length).fill(null)]; } catch (e) {} history.replaceState(null, '', location.pathname); }
  else { try { const t = JSON.parse(localStorage.getItem('tb-team')); if (Array.isArray(t) && t.length === 6) team = t.map(x => x && SP[x.s] ? x : null); } catch (e) {} }
  sel = Math.max(0, team.findIndex(x => !x)); if (team.every(Boolean)) sel = 0;
  mode = team[sel] ? 'moves' : 'pokemon';
  setName(teamName); bootTools(); bind(); initTips(); initSelectOnFocus(); render();
});
})();
