// The workshop: try parts on, paint, build planes, and arm the airfield. The real plane stands behind the sheet.
// Picking a part puts it on that plane to look at. Nothing is paid or fitted until BUILD IT, which does it all at once.
import { PARTS, SLOTS, PAINTS, GOODS, NEW_PLANE, HANGAR, FLAK, STARTER, statsOf, canPay, bill } from '../../shared/parts.js';
import { swatch } from './paint.js';
const $ = (s) => document.querySelector(s), box = $('#shop'), esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const TABS = { ...SLOTS, paint: 'Paint', planes: 'Planes', field: 'Airfield' }, HEAD = { engine: 'SWAP YOUR ENGINE', wings: 'CHANGE YOUR WINGS', tail: 'REFIT THE TAIL', guns: 'ARM IT', hull: 'PICK A BODY', paint: 'PICK YOUR PAINT', planes: 'YOUR HANGAR', field: 'GUARD YOUR STUFF' };
const MORE = [['vmax', 'km/h top speed', 3.6], ['thrust', 'engine pull', 1], ['turn', '% turning', 100], ['roll', '% rolling', 40], ['stall', 'km/h landing speed', 3.6, true], ['hp', 'hull', 1], ['dps', 'gun damage', 1], ['cargo', 'cargo space', 1], ['steady', '% storm handling', 100]];
const SPEC = [['vmax', 'SPEED', 3.6], ['thrust', 'PULL', 1], ['turn', 'TURN', 100], ['hp', 'HULL', 1], ['dps', 'GUNS', 1], ['cargo', 'CARGO', 1]];
let tab = 'wings', me, say, on = {}, plan = null, sent = false, look = false, number = 0;
const price = (c) => Object.keys(c).filter((k) => c[k]).map((k) => `${c[k]} ${GOODS[k].toLowerCase()}`).join(', ');
const real = () => me.planes[me.at], shown = () => plan || real();

/** Puts something on the plane outside, without building it. */
function attempt(change, slot) {
  if (sent) return; const own = real(), base = shown(); plan = { fresh: !!plan?.fresh, no: base.no, paint: base.paint, ...change, fit: { ...base.fit, ...change.fit } };
  if (!plan.fresh && plan.paint === own.paint && !bill(me, plan.fit).swap.length) plan = null;
  if (!plan) look = false; render(); $('#list .trying')?.scrollIntoView({ block: 'nearest' }); on.tried?.(); if (slot) on.face?.(slot);
}
function putBack() { plan = null; sent = look = false; render(); on.tried?.(); }
function design() { number ||= 100 + Math.floor(Math.random() * 899); tab = 'engine'; attempt({ fresh: true, no: number, paint: PAINTS[me.planes.length % PAINTS.length], fit: STARTER }, 'hull'); $('#list').scrollTop = 0; }

export const shop = {
  open: false, tab: () => tab, /** The plane being tried out, or null. */ get plan() { return this.open ? plan : null; }, get look() { return look; },
  show(m, send, calls) { me = m; say = send; on = calls; plan = null; sent = look = false; this.open = true; box.hidden = false; document.body.classList.add('shopping'); render(); },
  hide() { const was = plan; this.open = false; plan = null; sent = look = false; box.hidden = true; document.body.classList.remove('shopping'); if (was) on.shut?.(); },
  /** News of what you own. Says 'new' or 'parts' when it is the answer to BUILD IT. */
  fresh(m) { me = m; if (!this.open) return ''; const built = sent && plan ? (plan.fresh ? 'new' : 'parts') : ''; if (built) { if (plan.fresh) number = 0; plan = null; sent = look = false; } render(); return built; },
  refused() { sent = false; if (this.open) render(); },
};
$('#shop .x').onclick = () => shop.hide();
$('#plan .back').onclick = putBack;
$('#plan .look').onclick = () => { look = !look; render(); };
$('#plan .build').onclick = () => { if (!plan || sent) return; sent = true; say({ k: 'build', fit: plan.fit, paint: plan.paint, fresh: plan.fresh, no: plan.no }); render(); };

/** The strip at the bottom: how the plane you see would fly, what it costs, and the button that builds it. */
function bottom() {
  $('#plan').hidden = !plan; box.classList.toggle('look', look); box.classList.toggle('trying', !!plan); if (!plan) return;
  const now = statsOf(real().fit), then = statsOf(plan.fit), { cost, build } = bill(me, plan.fit, plan.fresh), pays = Object.keys(cost).filter((k) => cost[k]), ok = canPay(me.stock, cost);
  $('#plan .spec').innerHTML = SPEC.map(([k, n, f]) => { const a = Math.round(now[k] * f), b = Math.round(then[k] * f), d = b - a; return `<span><small>${n}</small><b>${b}</b><i class="${d > 0 ? 'plus' : d < 0 ? 'minus' : ''}">${d ? (d > 0 ? '+' : '−') + Math.abs(d) : '·'}</i></span>`; }).join('');
  const short = pays.filter((k) => me.stock[k] < cost[k]).map((k) => `${cost[k] - me.stock[k]} ${GOODS[k].toLowerCase()}`);
  $('#plan .bill').innerHTML = pays.length ? `Costs <b>${price(cost)}</b>${short.length ? `<em>Short by ${short.join(', ')}</em>` : ''}` : 'Free: <b>it’s all in your depot</b>';
  const b = $('#plan .build'); b.textContent = sent ? 'BUILDING' : plan.fresh ? 'BUILD PLANE' : build.length ? 'BUILD IT' : 'FIT IT'; b.disabled = sent || !ok; $('#plan .look').textContent = look ? 'PARTS' : 'LOOK';
}
function render() {
  const plane = shown(), own = real(); $('#shop h2').textContent = look ? 'LOOK IT OVER' : HEAD[tab]; $('#shop header small').textContent = plan ? (plan.fresh ? `NEW PLANE · No. ${plan.no} · NOT BUILT YET` : `${own.name.toUpperCase()} · TRYING OUT`) : `${own.name.toUpperCase()} · No. ${own.no}`;
  $('#stock').innerHTML = Object.entries(GOODS).map(([k, n]) => `<span><b>${me.stock[k]}</b> ${n}</span>`).join('');
  const nav = $('#shop nav'); nav.replaceChildren(...Object.entries(TABS).map(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.className = k === tab ? 'on' : ''; b.onclick = () => { tab = k; render(); $('#list').scrollTop = 0; on.face?.(k); }; return b; })); nav.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const list = $('#list'), rows = []; const row = (o) => { const d = document.createElement('div'); d.className = 'part' + (o.on ? ' on' : '') + (o.trying ? ' trying' : ''); d.innerHTML = `<h3>${esc(o.name)}</h3><p>${esc(o.note)}</p>${o.diff || ''}${o.cost ? `<span class="cost">${o.cost}</span>` : ''}`; const b = document.createElement('button'); b.textContent = o.label; b.disabled = !!o.off; if (o.act) { b.onclick = o.act; if (o.whole) { b.className = 'see'; d.onclick = (e) => { if (e.target !== b) o.act(); }; } } d.append(b); rows.push(d); };
  if (SLOTS[tab]) for (const [id, p] of Object.entries(PARTS)) { if (p.slot !== tab) continue; const fitted = (plan?.fresh ? STARTER : own.fit)[tab], here = plane.fit[tab] === id, have = p.starter || me.parts[id] > 0, now = statsOf({ ...plane.fit, [tab]: fitted }), then = statsOf({ ...plane.fit, [tab]: id }); const plus = [], minus = []; for (const [k, n, f, less] of MORE) { const d = Math.round((then[k] - now[k]) * f); if (d) ((less ? d < 0 : d > 0) ? plus : minus).push(`${d > 0 ? '+' : ''}${d} ${n}`); }
    const diff = `${plus.length ? `<span class="plus">${plus.join(', ')}</span>` : ''}${minus.length ? `<span class="minus">${minus.join(', ')}</span>` : ''}`, trying = here && id !== fitted;
    row({ name: p.name + (!p.starter && me.parts[id] > 0 ? ` ×${me.parts[id]}` : ''), note: p.note, diff, cost: id === fitted ? '' : have ? 'In your depot' : price(p.cost), on: id === fitted, trying, label: here ? (trying ? 'TRYING' : 'FITTED') : id === fitted ? 'PUT BACK' : 'SEE IT', off: here, whole: !here, act: here ? null : () => attempt({ fit: { [tab]: id } }, tab) }); }
  else if (tab === 'paint') { const d = document.createElement('div'); d.className = 'paints'; for (const id of PAINTS) { const b = document.createElement('button'), c = swatch(id); b.textContent = id; b.className = plane.paint === id ? 'on' : ''; b.style.background = `linear-gradient(115deg, ${c[0]} 55%, ${c[2]} 55% 68%, ${c[1]} 68%)`; b.onclick = () => (plan ? attempt({ paint: id }) : say({ k: 'paint', id })); d.append(b); } rows.push(d); }
  else if (tab === 'planes') { me.planes.forEach((p, i) => { const here = i === me.at && !plan?.fresh; row({ name: `${p.name} · No. ${p.no}`, note: [p.fit.engine, p.fit.wings, p.fit.guns].map((k) => PARTS[k].name).join(', '), on: here, label: here ? 'FLYING' : 'FLY IT', off: here || sent, act: () => { if (plan) putBack(); if (i !== me.at) say({ k: 'use', at: i }); } }); }); if (me.planes.length < HANGAR) row({ name: 'Another plane', note: 'Choose its parts and see it first, then build it', cost: `From ${price(NEW_PLANE)}`, trying: !!plan?.fresh, label: plan?.fresh ? 'TRYING' : 'DESIGN IT', off: !!plan?.fresh, act: design }); }
  else { const c = FLAK[me.flak]; row({ name: me.flak ? `Flak guns, level ${me.flak}` : 'Flak guns', note: 'Shoot at pirates and thieves near your airfield while you’re out', on: me.flak > 0, cost: c ? price(c) : '', label: c ? 'BUILD' : 'BEST', off: !c || !canPay(me.stock, c), act: () => say({ k: 'flak' }) }); }
  list.replaceChildren(...rows); bottom();
}
