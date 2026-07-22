/* Childcare Safety Toolkit — client-side only, no dependencies, data in localStorage. */
'use strict';

// Example starting ratios (one adult per N children). THESE ARE EXAMPLES ONLY — every center
// must set the limits its licensing authority legally requires. Loosely reflects commonly
// cited group-care guidance; not legal advice.
const DEFAULT_RATIOS = [
  { id: 'infant', name: 'Infants (0–12 mo)', perAdult: 4 },
  { id: 'toddler', name: 'Toddlers (1–2 yr)', perAdult: 6 },
  { id: 'preschool', name: 'Preschool (3–4 yr)', perAdult: 10 },
  { id: 'prek', name: 'Pre-K (4–5 yr)', perAdult: 12 },
  { id: 'school', name: 'School-age (5+ yr)', perAdult: 15 },
];

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
};

let ratios = store.get('cst.ratios', null) || DEFAULT_RATIOS.map((r) => ({ ...r }));
let counts = store.get('cst.counts', {}); // { groupId: { children, staff } }
let roster = store.get('cst.roster', []); // [{ id, name, present }]

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, attrs = {}, kids = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const kid of [].concat(kids)) n.append(kid);
  return n;
};

/* ── Tabs ─────────────────────────────────────────────────────────── */
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== tab.dataset.tab; });
  });
});

/* ── Ratio Guard ──────────────────────────────────────────────────── */
function requiredStaff(children, perAdult) {
  return children > 0 && perAdult > 0 ? Math.ceil(children / perAdult) : 0;
}

function renderGroups() {
  const host = $('#groups');
  host.textContent = '';
  let overGroups = 0, totalChildren = 0, staffNeeded = 0, staffPresent = 0;

  for (const g of ratios) {
    const c = counts[g.id] || { children: 0, staff: 0 };
    const need = requiredStaff(c.children, g.perAdult);
    const over = c.staff < need;
    if (over) overGroups++;
    totalChildren += c.children; staffNeeded += need; staffPresent += c.staff;

    const badge = el('span', { class: `badge ${over ? 'over' : 'ok'}`, text: over ? 'OVER RATIO' : 'OK' });
    const head = el('div', { class: 'group-head' }, [
      el('div', {}, [
        el('div', { class: 'group-name', text: g.name }),
        el('div', { class: 'group-ratio', text: `Limit 1 : ${g.perAdult}` }),
      ]),
      badge,
    ]);

    const stepper = (kind, value) => {
      const input = el('input', { type: 'number', min: '0', inputmode: 'numeric', value: String(value), 'aria-label': `${kind} in ${g.name}` });
      const dec = el('button', { type: 'button', 'aria-label': 'decrease', text: '−' });
      const inc = el('button', { type: 'button', 'aria-label': 'increase', text: '+' });
      const commit = (v) => { counts[g.id] = { ...(counts[g.id] || { children: 0, staff: 0 }), [kind]: Math.max(0, v | 0) }; store.set('cst.counts', counts); renderGroups(); };
      dec.onclick = () => commit((parseInt(input.value, 10) || 0) - 1);
      inc.onclick = () => commit((parseInt(input.value, 10) || 0) + 1);
      input.onchange = () => commit(parseInt(input.value, 10) || 0);
      return el('div', { class: 'stepper' }, [dec, input, inc]);
    };

    const inputs = el('div', { class: 'group-inputs' }, [
      el('div', { class: 'field' }, [el('label', { text: 'Children' }), stepper('children', c.children)]),
      el('div', { class: 'field' }, [el('label', { text: 'Staff' }), stepper('staff', c.staff)]),
    ]);

    const note = el('div', { class: `group-note ${over ? 'over' : ''}` });
    if (c.children === 0) note.textContent = 'No children in this group right now.';
    else if (over) note.textContent = `Needs ${need} staff for ${c.children} children — add ${need - c.staff} more, or move ${c.children - c.staff * g.perAdult} child(ren).`;
    else note.textContent = `${c.staff} staff for ${c.children} children — within the limit.`;

    host.append(el('div', { class: 'group' }, [head, inputs, note]));
  }

  const ok = overGroups === 0;
  const status = $('#overall-status');
  status.textContent = totalChildren === 0 ? '—' : ok ? 'OK' : `${overGroups}!`;
  status.className = `summary-status ${totalChildren === 0 ? '' : ok ? 'ok' : 'over'}`;
  $('#overall-detail').textContent = totalChildren === 0
    ? 'Add the children and staff present in each group.'
    : ok
      ? `${totalChildren} children · ${staffPresent} staff · all groups within ratio.`
      : `${overGroups} group(s) OVER RATIO — center needs at least ${staffNeeded} staff, has ${staffPresent}.`;
}

/* ── Ratio editor ─────────────────────────────────────────────────── */
function renderRatioEditor() {
  const host = $('#ratio-editor');
  host.textContent = '';
  for (const g of ratios) {
    const input = el('input', { type: 'number', min: '1', inputmode: 'numeric', value: String(g.perAdult), 'aria-label': `Children per adult for ${g.name}` });
    input.onchange = () => { g.perAdult = Math.max(1, parseInt(input.value, 10) || 1); input.value = String(g.perAdult); store.set('cst.ratios', ratios); renderGroups(); };
    host.append(el('div', { class: 'ratio-edit-row' }, [
      el('span', { text: g.name }),
      el('div', { class: 'r' }, ['1 : ', input]),
    ]));
  }
}
$('#reset-ratios').onclick = () => { ratios = DEFAULT_RATIOS.map((r) => ({ ...r })); store.set('cst.ratios', ratios); renderRatioEditor(); renderGroups(); };

/* ── Attendance ───────────────────────────────────────────────────── */
function renderRoster() {
  const host = $('#roster');
  host.textContent = '';
  if (roster.length === 0) {
    host.append(el('li', { class: 'empty', text: 'No children yet. Add names to start a headcount.' }));
  }
  for (const child of roster) {
    const li = el('li', { class: child.present ? 'present' : 'absent' }, [
      el('span', { class: 'dot' }),
      el('span', { class: 'rname', text: child.name }),
      el('span', { class: 'state', text: child.present ? 'Present' : 'Absent' }),
    ]);
    const rm = el('button', { class: 'remove', 'aria-label': `Remove ${child.name}`, text: '×' });
    rm.onclick = (e) => { e.stopPropagation(); roster = roster.filter((c) => c.id !== child.id); persistRoster(); };
    li.append(rm);
    li.onclick = () => { child.present = !child.present; persistRoster(); };
    host.append(li);
  }
  const present = roster.filter((c) => c.present).length;
  $('#present-count').textContent = String(present);
  $('#total-count').textContent = String(roster.length);
  $('#present-label').textContent = present === 1 ? 'present' : 'present';
}
function persistRoster() { store.set('cst.roster', roster); renderRoster(); }

$('#add-child').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#child-name');
  const name = input.value.trim();
  if (!name) return;
  roster.push({ id: Date.now() + '' + Math.random().toString(36).slice(2, 6), name, present: true });
  input.value = '';
  persistRoster();
});

/* ── Boot ─────────────────────────────────────────────────────────── */
renderRatioEditor();
renderGroups();
renderRoster();
