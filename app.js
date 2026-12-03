'use strict';
/* Unterlagen digital – alles läuft lokal auf dem Handy.
   Gespeichert wird nur die Einrichtung (Name, Adressen, Bereiche) im Speicher des Browsers.
   Fotos, PDFs und gelesene Texte bleiben nur im Arbeitsspeicher, bis "Fertig" getippt wird. */

// Bei jeder Änderung: hier UND in sw.js die Versionsnummer erhöhen.
const APP_VERSION = '2.3';
const APP_STAND = '03.12.2026';
const STORE_KEY = 'bfm-unterlagen-v1';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };

const ICON = {
  cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  img: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 17h4"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  archiv: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/></svg>',
  scan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 12h10"/></svg>',
};

/* ---------------- Vorgaben ---------------- */
const TEXT_DOK = 'Hallo,\n\nich war am {datum} bei der Fortbildung „{bezeichnung}“. Die Bescheinigung hängt an.\n\nViele Grüße\n{vorname} {nachname}, Nr. {nr}';

// "Sitzung": der Kollege trägt selbst ein, welche (Vorschläge antippbar)
const SITZUNG = () => ({
  name: 'Sitzung', ohneDok: true, fahrzeug: false, bez: '',
  frage: 'Welche Sitzung?', vorschlaege: ['Teamleitersitzung', 'Logistikersitzung'],
  text: 'Hallo,\n\nich war am {datum} bei der {bezeichnung}. Bitte in die Liste eintragen.\n\nViele Grüße\n{vorname} {nachname}, Nr. {nr}',
});

function vorgaben() {
  return {
    contacts: [
      { id: 'gl13', name: 'GL 13 Gruppenpostfach', email: '', mode: 'anhang' },
      { id: 'dir-nord', name: 'Direktion Nord', email: '', mode: 'anhang' },
      { id: 'dir-sued', name: 'Direktion Süd', email: '', mode: 'anhang' },
      // Persönliche Adressen stehen bewusst NICHT im Code (App ist öffentlich) – jeder trägt sie selbst ein.
      { id: 'tl-rd', name: 'Teamleiter Rettungsdienst', email: '', mode: 'text' },
      { id: 'tl-bbk', name: 'Teamleiter BBK-THL', email: '', mode: 'text' },
      { id: 'tl-wasser', name: 'Teamleiter Wasserrettung', email: '', mode: 'text' },
      { id: 'tl-infra', name: 'Teamleiter Infrastruktur', email: '', mode: 'text' },
      { id: 'tl-fgw', name: 'Teamleiter Fahrzeug- und Gerätewesen', email: '', mode: 'text' },
      { id: 'waf', name: 'Wachabteilungsführung', email: '', mode: 'text' },
    ],
    bereiche: [
      { id: 'rd', name: 'Rettungsdienst', ohneDok: false, fahrzeug: false, bez: '', an: ['gl13', 'DIREKTION', 'tl-rd'], text: TEXT_DOK },
      { id: 'bbk', name: 'BBK-THL', ohneDok: false, fahrzeug: false, bez: 'BBK-THL', an: ['gl13', 'DIREKTION', 'tl-bbk'], text: TEXT_DOK },
      { id: 'wasser', name: 'Wasserrettung', ohneDok: false, fahrzeug: false, bez: '', an: ['gl13', 'DIREKTION', 'tl-wasser'], text: TEXT_DOK },
      { id: 'arzt', name: 'Ärztliche Untersuchung', ohneDok: false, fahrzeug: false, bez: 'Eignungsuntersuchung', an: ['gl13', 'DIREKTION'], text: 'Hallo,\n\nanbei meine Bescheinigung „{bezeichnung}“ vom {datum}.\n\nViele Grüße\n{vorname} {nachname}, Nr. {nr}' },
      { id: 'sonst', name: 'Sonstige Fortbildung', ohneDok: false, fahrzeug: false, bez: '', an: ['gl13', 'DIREKTION'], text: TEXT_DOK },
      { id: 'masch', name: 'Maschinistenfortbildung', ohneDok: true, fahrzeug: true, bez: '', an: ['tl-bbk'], text: 'Hallo,\n\nich habe am {datum} die jährliche Maschinistenfortbildung für das Fahrzeug {fahrzeug} gemacht. Bitte in die Liste eintragen.\n\nViele Grüße\n{vorname} {nachname}, Nr. {nr}' },
      { id: 'tls', ...SITZUNG(), an: ['tl-rd', 'tl-bbk', 'tl-wasser', 'tl-infra', 'tl-fgw'] },
    ],
    // Erkennung: Stichwort auf der Bescheinigung -> Name im Dateinamen + Bereich. "+" = alle Wörter müssen vorkommen.
    regeln: [
      { id: uid(), stichwort: 'gesundheitliche Eignung', bez: 'Eignungsuntersuchung {G}', bereich: 'arzt' },
      { id: uid(), stichwort: 'Eignungsuntersuchung', bez: 'Eignungsuntersuchung {G}', bereich: 'arzt' },
      { id: uid(), stichwort: 'Simulationstraining + Notfallsanit', bez: 'NotSan Simulationstraining', bereich: 'rd' },
      { id: uid(), stichwort: 'Notfallsanit', bez: 'NotSan Fortbildung', bereich: 'rd' },
      { id: uid(), stichwort: 'Rettungssanit', bez: 'RS Fortbildung', bereich: 'rd' },
      { id: uid(), stichwort: 'BBK', bez: 'BBK-THL', bereich: 'bbk' },
      { id: uid(), stichwort: 'Wasserrettung', bez: 'Wasserrettung', bereich: 'wasser' },
      { id: uid(), stichwort: 'Rettungsschwimm', bez: 'Rettungsschwimmer', bereich: 'wasser' },
    ],
  };
}

const SCHEMA = 6;
const TL_IDS = [['tl-rd', 'Rettungsdienst'], ['tl-bbk', 'BBK-THL'], ['tl-wasser', 'Wasserrettung'], ['tl-infra', 'Infrastruktur'], ['tl-fgw', 'Fahrzeug- und Gerätewesen']];

function load() {
  let c = null;
  try { const raw = localStorage.getItem(STORE_KEY); if (raw) c = JSON.parse(raw); } catch (e) { c = null; }
  const d = vorgaben();
  if (!c || !Array.isArray(c.contacts) || !Array.isArray(c.bereiche)) { c = d; c.schema = SCHEMA; }
  if (!Array.isArray(c.regeln)) c.regeln = d.regeln;
  if (c.schema === 2) {
    // Version 1.1 -> 1.2: Namen ohne "/WAF", neuer Eintrag Wachabteilungsführung. Adressen bleiben.
    c.contacts.forEach((x) => { if (/^Teamleiter\/WAF /.test(x.name)) x.name = x.name.replace('Teamleiter/WAF ', 'Teamleiter '); });
    if (!c.contacts.some((x) => x.id === 'waf')) {
      const i = c.contacts.findIndex((x) => x.id === 'tl-wasser');
      c.contacts.splice(i >= 0 ? i + 1 : c.contacts.length, 0, { id: 'waf', name: 'Wachabteilungsführung', email: '', mode: 'text' });
    }
    c.schema = 3;
  }
  if (c.schema === 3) {
    // Version 1.3 -> 1.4: "Teamleitersitzung" wird "Sitzung" mit freiem Feld. Empfänger bleiben.
    const t = c.bereiche.find((x) => x.id === 'tls');
    if (t && !t.frage) Object.assign(t, SITZUNG(), { an: t.an });
    c.schema = 4;
  }
  if (c.schema === 4) {
    // Version 1.4 -> 1.5: Fachabteilungsführung entfällt (Eintrag und Zuordnung zu Bereichen) ...
    c.contacts = c.contacts.filter((x) => x.id !== 'fafue');
    c.bereiche.forEach((b) => { b.an = b.an.filter((id) => id !== 'fafue'); });
    // ... und neue Einträge Teamleiter Infrastruktur / Fahrzeug- und Gerätewesen (auch bei "Sitzung")
    let nach = 'tl-wasser';
    for (const [id, name] of [['tl-infra', 'Teamleiter Infrastruktur'], ['tl-fgw', 'Teamleiter Fahrzeug- und Gerätewesen']]) {
      if (!c.contacts.some((x) => x.id === id)) {
        const i = c.contacts.findIndex((x) => x.id === nach);
        c.contacts.splice(i >= 0 ? i + 1 : c.contacts.length, 0, { id, name, email: '', mode: 'text' });
        const t = c.bereiche.find((x) => x.id === 'tls');
        if (t && !t.an.includes(id)) t.an.push(id);
      }
      nach = id;
    }
    c.schema = 5;
  }
  if (c.schema === 5) {
    // Version 1.6 -> 1.7: Nummer in die Grußzeile (nur wenn der Text noch mit "{vorname} {nachname}" endet).
    c.bereiche.forEach((b) => {
      if (b.text && !b.text.includes('{nr}')) b.text = b.text.replace(/\n\{vorname\} \{nachname\}\s*$/, '\n{vorname} {nachname}, Nr. {nr}');
    });
    c.schema = SCHEMA;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(c)); } catch (e) { /* egal */ }
  }
  if (!c.schema || c.schema < 2) {
    // Version 1.0 -> 1.5: Teamleiter je Bereich. Eigene Einträge bleiben erhalten.
    const alt = c;
    const n = d;
    n.profile = alt.profile;
    n.regeln = alt.regeln;
    for (const id of ['gl13', 'dir-nord', 'dir-sued']) {
      const o = alt.contacts.find((x) => x.id === id), z = n.contacts.find((x) => x.id === id);
      if (o && z) Object.assign(z, { email: o.email, mode: o.mode, name: o.name });
    }
    const tl = alt.contacts.find((x) => x.id === 'teamleiter');
    if (tl && tl.email) TL_IDS.forEach(([id]) => { n.contacts.find((x) => x.id === id).email = tl.email; });
    n.contacts.push(...alt.contacts.filter((x) => String(x.id).startsWith('c-')));
    n.bereiche.push(...alt.bereiche.filter((x) => String(x.id).startsWith('b-')).map((b) => Object.assign(b, { an: b.an.filter((id) => id !== 'teamleiter') })));
    n.schema = SCHEMA;
    c = n;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(c)); } catch (e) { /* egal */ }
  }
  c.profile = Object.assign({ vorname: '', nachname: '', nr: '', direktion: '' }, c.profile || {});
  delete c.profile.punkt; // Der Punkt in "NameNr." auf dem Aushang ist nur die Abkürzung – kein Punkt im Dateinamen.
  return c;
}
let cfg = load();
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch (e) { toast('Speichern ging nicht.'); }
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* egal */ }

/* ---------------- Hilfen ---------------- */
const ownDirId = () => (cfg.profile.direktion === 'sued' ? 'dir-sued' : 'dir-nord');
const contact = (id) => cfg.contacts.find((c) => c.id === (id === 'DIREKTION' ? ownDirId() : id));
const bereich = (id) => cfg.bereiche.find((b) => b.id === id);
const resolveAn = (b) => [...new Set((b ? b.an : []).map((id) => (id === 'DIREKTION' ? ownDirId() : id)))]
  .filter((id) => hasMail(contact(id)));
// Ein Eintrag kann mehrere Adressen haben (mit Komma getrennt)
const mails = (c) => String((c && c.email) || '').split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
function hasMail(c) { const m = mails(c); return m.length > 0 && m.every(validEmail); }

function clean(s) { return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim(); }
function fileBase(jahr, bez) {
  const p = cfg.profile;
  return `TNB_${clean(jahr)}_${clean(bez)}_${clean(p.nachname)}${clean(p.nr)}_${clean(p.vorname)}`;
}
function fill(t, v) {
  let out = String(t || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  // Ohne Nummer: ", Nr." am Zeilenende weglassen
  if ('nr' in v && !String(v.nr || '').trim()) out = out.replace(/,?[ \t]*Nr\.[ \t]*(?=\r?\n|$)/gm, '');
  return out;
}
function profileOk() { const p = cfg.profile; return p.vorname && p.nachname && p.direktion; } // Nr. ist freiwillig
const validEmail = (e) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(e || '').trim());

let toastT = null;
function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, ms);
}

function copyText(t) {
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).catch(() => fallbackCopy(t)); ok = true; }
  } catch (e) { ok = false; }
  if (!ok) fallbackCopy(t);
}
function fallbackCopy(t) {
  const ta = document.createElement('textarea');
  ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { /* egal */ }
  ta.remove();
}

/* ---------------- Zustand & Navigation ---------------- */
const S = {
  view: profileOk() ? 'home' : 'setup',
  stack: [],
  pages: [],        // {id, file, rot, corners, mode, jpeg, w, h, thumb}
  importPdf: null,  // {bytes, name, seiten, thumb, text}
  doc: null,
  pdf: null,
  send: null,
  melden: null,
  editId: null,     // für Adresse/Bereich/Regel bearbeiten
  docId: null,      // Archiv-Eintrag des aktuellen Dokuments
  docErstellt: 0,
  nurAnsicht: false, // aus "Versendet" geöffnet: nicht als angefangen überschreiben
  archivListe: null,
  archivZahl: { angefangen: 0, versendet: 0 },
};

function go(view) {
  S.stack.push(S.view);
  S.view = view;
  history.pushState({ v: view }, '');
  render();
  window.scrollTo(0, 0);
}
function goBack() {
  if (!S.stack.length) return;
  S.view = S.stack.pop();
  render();
  window.scrollTo(0, 0);
}
function resetTo(view) { S.stack = []; S.view = view; render(); window.scrollTo(0, 0); }
window.addEventListener('popstate', () => { if (!$('#editor').hidden) { closeEditor(); return; } goBack(); });

function render() {
  const def = VIEWS[S.view];
  const active = document.activeElement;
  const focusId = active && active.id && $('#view').contains(active) ? active.id : null;
  const sel = focusId && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  $('#title').textContent = typeof def.title === 'function' ? def.title() : def.title;
  $('#back').hidden = S.stack.length === 0;
  $('#gear').hidden = S.view !== 'home';
  $('#view').innerHTML = def.html();
  if (def.bind) def.bind($('#view'));
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) { el.focus({ preventScroll: true }); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* egal */ } }
  }
}

/* ---------------- Bausteine ---------------- */
function profileFields() {
  const p = cfg.profile;
  return `
  <label class="field"><span>Vorname</span><input id="pf-vorname" autocomplete="given-name" value="${esc(p.vorname)}" placeholder="Maximilian"></label>
  <label class="field"><span>Nachname</span><input id="pf-nachname" autocomplete="family-name" value="${esc(p.nachname)}" placeholder="Mustermann"></label>
  <label class="field"><span>Nr. <i>(falls vorhanden – sonst leer lassen)</i></span><input id="pf-nr" inputmode="numeric" autocomplete="off" value="${esc(p.nr)}" placeholder="9"></label>
  <div class="field"><span>Zuständige Direktion</span>
    <div class="seg" id="pf-dir">
      <button type="button" data-d="nord" class="${p.direktion === 'nord' ? 'on' : ''}">Nord</button>
      <button type="button" data-d="sued" class="${p.direktion === 'sued' ? 'on' : ''}">Süd</button>
    </div></div>
  <div class="preview"><small>So heißen deine Dateien:</small><code id="pf-prev"></code></div>`;
}
function bindProfile(root) {
  const upd = () => {
    const p = cfg.profile;
    const t = { vorname: p.vorname || 'Vorname', nachname: p.nachname || 'Nachname', nr: p.nr || '' };
    $('#pf-prev', root).textContent = `TNB_2026_RS Fortbildung_${clean(t.nachname)}${clean(t.nr)}_${clean(t.vorname)}.pdf`;
  };
  ['vorname', 'nachname', 'nr'].forEach((k) => {
    $('#pf-' + k, root).addEventListener('input', (e) => { cfg.profile[k] = e.target.value.trim(); save(); upd(); });
  });
  $$('#pf-dir button', root).forEach((b) => b.addEventListener('click', () => {
    cfg.profile.direktion = b.dataset.d; save();
    $$('#pf-dir button', root).forEach((x) => x.classList.toggle('on', x === b));
  }));
  upd();
}
// Adressfelder: eins, mit „+ weitere Adresse“ beliebig viele. Gespeichert wird mit Komma getrennt.
function addrInputs(key, email, min = 1) {
  const list = String(email || '').split(/[,;\s]+/).filter(Boolean);
  while (list.length < min) list.push('');
  return `<div class="addrs" data-key="${esc(key)}">${list.map((v, i) =>
    `<input type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" id="ad-${esc(key)}-${i}" value="${esc(v)}" placeholder="Adresse ${i + 1}">`).join('')}
    <button type="button" class="addmore" data-more>+ weitere Adresse</button></div>`;
}
function readAddrs(box) { return $$('input', box).map((i) => i.value.trim()).filter(Boolean).join(', '); }
function bindAddrs(box, onChange) {
  if (!box) return;
  box.addEventListener('input', () => onChange(readAddrs(box)));
  $('[data-more]', box).onclick = () => {
    const n = $$('input', box).length;
    const inp = document.createElement('input');
    Object.assign(inp, { type: 'email', inputMode: 'email', autocomplete: 'off', spellcheck: false, id: `ad-${box.dataset.key}-${n}`, placeholder: 'Adresse ' + (n + 1) });
    inp.setAttribute('autocapitalize', 'off');
    box.insertBefore(inp, $('[data-more]', box));
    inp.focus();
  };
}
// Alle Empfänger-Adressen trägt jeder Kollege selbst ein – im Code steht keine einzige Adresse.
const PFLICHT = ['gl13', 'dir-nord', 'dir-sued'];
const MEINE = () => PFLICHT.concat(TL_IDS.map(([id]) => id), 'waf');
function tlFields() {
  const row = (id) => {
    const c = contact(id);
    if (!c) return '';
    return `<div class="field"><span class="fhead">${esc(c.name)} ${tag(c.mode)}</span>${addrInputs(id, c.email)}</div>`;
  };
  return `<div class="tlbox">
    <p class="hint small">Laut Aushang „Digitale Unterlagen“: GL 13 und deine Direktion bekommen jede Unterlage (nur Anhang).</p>
    ${PFLICHT.map(row).join('')}
    <p class="hint small">Teamleiter und Wachabteilungsführung bekommen das PDF mit kurzem Text. Pro Eintrag beliebig viele Adressen, leer lassen, wenn es keine gibt.</p>
    ${TL_IDS.map(([id]) => id).concat('waf').map(row).join('')}
    <p class="hint small">Die Adressen bleiben nur auf diesem Handy.</p></div>`;
}
function bindTl(root) {
  MEINE().forEach((id) => {
    bindAddrs($(`.addrs[data-key="${id}"]`, root), (v) => { const c = contact(id); if (c) { c.email = v; save(); } });
  });
}
function tlError() {
  for (const id of MEINE()) {
    const c = contact(id);
    if (c && c.email && !hasMail(c)) return `Eine Adresse bei „${c.name}“ sieht nicht richtig aus.`;
  }
  return '';
}

function profileError() {
  const p = cfg.profile;
  if (!p.vorname) return 'Bitte deinen Vornamen eintragen.';
  if (!p.nachname) return 'Bitte deinen Nachnamen eintragen.';
  if (!p.direktion) return 'Bitte deine Direktion wählen.';
  return '';
}
function showErr(msg, id = 'err') { const e = document.getElementById(id); if (e) { e.textContent = msg; e.hidden = !msg; if (msg) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }

function tag(mode) { return `<span class="tag ${mode}">${mode === 'text' ? 'mit Text' : 'nur Anhang'}</span>`; }

function recipientList(selected, prefix, ohneTag) {
  const own = ownDirId();
  return cfg.contacts.map((c) => {
    const has = hasMail(c);
    return `<label class="rcp ${has ? '' : 'off'}">
      <input type="checkbox" data-c="${esc(c.id)}" id="${prefix}-${esc(c.id)}" ${selected.has(c.id) && has ? 'checked' : ''} ${has ? '' : 'disabled'}>
      <span class="rn">${esc(c.name)}${c.id === own ? ' <em>deine</em>' : ''}<small>${has ? esc(mails(c).join(', ')) : (c.email ? 'Adresse fehlerhaft – in den Einstellungen prüfen' : 'Adresse fehlt – in den Einstellungen eintragen')}</small></span>
      ${ohneTag ? '' : tag(c.mode)}</label>`;
  }).join('');
}

/* ---------------- Ansichten ---------------- */
const VIEWS = {};

VIEWS.setup = {
  title: 'Einrichtung',
  html() {
    return `
    <p class="lead">Einmalig deine Angaben. Sie bleiben nur auf diesem Handy und werden für den Dateinamen und die Mails gebraucht.</p>
    ${profileFields()}
    <h2>E-Mail-Adressen <i class="opt">(auch später möglich)</i></h2>
    ${tlFields()}
    <p class="err" id="err" hidden></p>
    <button class="primary wide" id="s-ok">Speichern und loslegen</button>`;
  },
  bind(root) {
    bindProfile(root);
    bindTl(root);
    $('#s-ok', root).onclick = () => {
      const e = profileError() || tlError();
      if (e) return showErr(e);
      save();
      resetTo('home');
    };
  },
};

VIEWS.home = {
  title: 'Unterlagen digital',
  html() {
    const offen = S.pages.length || S.importPdf;
    return `
    <p class="hello">Hallo ${esc(cfg.profile.vorname)}</p>
    ${offen ? `<div class="offen"><button class="big warn" id="h-weiter">${ICON.pdf}<span><b>Angefangenes Dokument</b><small>${S.importPdf ? 'PDF' : S.pages.length + ' Seite(n)'} – weitermachen</small></span></button>
      <button class="delbig" id="h-weg" aria-label="Angefangenes Dokument löschen">${ICON.trash}<span>Löschen</span></button></div>` : ''}
    <button class="big primary" id="h-scan">${ICON.cam}<span><b>Bescheinigung fotografieren</b><small>Wird zum PDF und automatisch benannt</small></span></button>
    <button class="big" id="h-pdf">${ICON.pdf}<span><b>Digitales PDF einfügen</b><small>Wenn du die Bescheinigung schon als PDF hast</small></span></button>
    <button class="big" id="h-melden">${ICON.check}<span><b>Nur melden</b><small>Ohne Dokument, z. B. Maschinistenfortbildung</small></span></button>
    <button class="big" id="h-archiv">${ICON.archiv}<span><b>Archiv</b><small>${S.archivZahl.angefangen} angefangen · ${S.archivZahl.versendet} versendet</small></span></button>
    <p class="note">Alles bleibt auf diesem Handy. Die App selbst schickt nichts ins Internet – verschickt wird nur über dein eigenes Mail-Programm.</p>
    <p class="version">Version ${APP_VERSION} · Stand ${APP_STAND}</p>`;
  },
  bind(root) {
    const w = $('#h-weiter', root);
    if (w) w.onclick = () => go('pages');
    const weg = $('#h-weg', root);
    if (weg) weg.onclick = () => dokumentVerwerfen();
    $('#h-scan', root).onclick = () => { neuesDokument(); $('#cam').click(); go('pages'); };
    $('#h-pdf', root).onclick = () => { neuesDokument(); $('#pdfin').click(); };
    $('#h-melden', root).onclick = () => { S.melden = null; go('melden'); };
    $('#h-archiv', root).onclick = () => { go('archiv'); zaehlen(); };
  },
};

function neuesDokument(sichern = true) {
  if (sichern && sichernT) sichernJetzt();   // angefangenes Dokument bleibt im Archiv
  clearTimeout(sichernT); sichernT = null;
  if (S.pdf && S.pdf.url) URL.revokeObjectURL(S.pdf.url);
  S.pages = []; S.importPdf = null; S.doc = null; S.pdf = null; S.send = null;
  S.docId = null; S.docErstellt = 0; S.nurAnsicht = false;
}

/* ---------------- Archiv-Anbindung ---------------- */
let sichernT = null;
function sichernBald() { clearTimeout(sichernT); sichernT = setTimeout(sichernJetzt, 600); }
function docZuSpeicher(d) {
  const a = d.auto && d.auto.status === 'fertig'
    ? { status: 'fertig', res: d.auto.res ? { datum: d.auto.res.datum, bez: d.auto.res.bez, bereichId: d.auto.res.bereichId, nameOk: d.auto.res.nameOk } : {} } : null;
  return { bereichId: d.bereichId, jahr: d.jahr, datum: d.datum, bez: d.bez, fname: d.fname, an: [...d.an], touched: d.touched || {}, auto: a };
}
function docAusSpeicher(o) {
  return Object.assign(neuesDoc(), o || {}, { an: new Set((o && o.an) || []), touched: (o && o.touched) || {}, auto: (o && o.auto) || null });
}
function sichernJetzt() {
  clearTimeout(sichernT); sichernT = null;
  if (S.nurAnsicht) return Promise.resolve();
  const hatInhalt = S.pages.some((p) => p.jpeg) || !!S.importPdf;
  if (!hatInhalt) {
    if (S.docId) { const id = S.docId; S.docId = null; return Archiv.del(id).then(zaehlen).catch(() => {}); }
    return Promise.resolve();
  }
  if (!S.docId) { S.docId = uid(); S.docErstellt = Date.now(); }
  const d = S.doc;
  const e = {
    id: S.docId, status: 'angefangen', erstellt: S.docErstellt, geaendert: Date.now(),
    titel: d && (d.bez || d.fname) ? docBase(d) : '',
    thumb: (S.pages[0] && S.pages[0].thumb) || (S.importPdf && S.importPdf.thumb) || '',
    seiten: S.importPdf ? (S.importPdf.seiten || 1) : S.pages.length,
    pages: S.pages.filter((p) => p.jpeg).map((p) => ({ id: p.id, file: p.file, rot: p.rot, corners: p.corners, mode: p.mode, jpeg: p.jpeg, w: p.w, h: p.h, thumb: p.thumb })),
    importPdf: S.importPdf ? { bytes: S.importPdf.bytes, name: S.importPdf.name, seiten: S.importPdf.seiten, thumb: S.importPdf.thumb, text: S.importPdf.text } : null,
    doc: d ? docZuSpeicher(d) : null,
  };
  return Archiv.put(e).then(zaehlen).catch((err) => toast('Konnte nicht im Archiv sichern: ' + (err && err.message ? err.message : err)));
}
async function zaehlen() {
  try {
    const l = await Archiv.all();
    S.archivListe = l;
    S.archivZahl = { angefangen: l.filter((e) => e.status === 'angefangen').length, versendet: l.filter((e) => e.status === 'versendet').length };
    if (S.view === 'home' || S.view === 'archiv') render();
  } catch (e) { /* Archiv nicht verfügbar */ }
}
async function ausArchivOeffnen(id) {
  const e = await Archiv.get(id);
  if (!e) { toast('Dieser Eintrag ist nicht mehr vorhanden.'); return zaehlen(); }
  neuesDokument();
  S.docId = e.id; S.docErstellt = e.erstellt || Date.now();
  if (e.status === 'versendet') {
    S.nurAnsicht = true;
    S.importPdf = { bytes: e.pdf, name: e.titel, seiten: e.seiten, thumb: e.thumb, text: '', canvas: null };
    S.doc = docAusSpeicher(e.doc);
    if (!S.doc.auto) S.doc.auto = { status: 'fertig', res: {} };
    await pdfErstellen();
    sendVorbereiten();
    resetTo('home'); go('send');
    return;
  }
  S.pages = (e.pages || []).map((p) => Object.assign({}, p));
  S.importPdf = e.importPdf ? Object.assign({}, e.importPdf, { canvas: null }) : null;
  S.doc = e.doc ? docAusSpeicher(e.doc) : null;
  if (S.importPdf && !(S.doc && S.doc.auto)) {
    Erkennung.pdfLesen(S.importPdf.bytes).then((x) => { if (S.importPdf) S.importPdf.canvas = x.bild; }).catch(() => {});
  }
  resetTo('home'); go('pages');
}
async function alsVersendet() {
  const gs = S.send.groups;
  if (gs.some((g) => !g.done) && !confirm('Es wurden noch nicht alle Mails geöffnet. Trotzdem als versendet ins Archiv legen?')) return;
  clearTimeout(sichernT); sichernT = null;
  if (!S.docId) { S.docId = uid(); S.docErstellt = Date.now(); }
  const d = S.doc, b = bereich(d.bereichId);
  const e = {
    id: S.docId, status: 'versendet', erstellt: S.docErstellt || Date.now(), geaendert: Date.now(), versendetAm: Date.now(),
    titel: S.pdf.name, thumb: (S.pages[0] && S.pages[0].thumb) || (S.importPdf && S.importPdf.thumb) || '',
    seiten: S.importPdf ? (S.importPdf.seiten || 1) : S.pages.length,
    pdf: S.pdf.bytes, bereich: b ? b.name : '', datum: d.datum,
    an: [...new Set(gs.flatMap((g) => g.to.map((c) => c.name)))],
    doc: docZuSpeicher(d),
  };
  try { await Archiv.put(e); } catch (err) { return toast('Ablegen ging nicht: ' + (err && err.message ? err.message : err)); }
  neuesDokument(false);
  resetTo('home');
  toast('Im Archiv unter „Versendet“ abgelegt.');
  zaehlen();
}
function pdfZeigen(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}
const fmtZeit = (ts) => { if (!ts) return ''; const d = new Date(ts); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

VIEWS.archiv = {
  title: 'Archiv',
  html() {
    const l = S.archivListe;
    if (!l) return '<p class="empty">Archiv wird geladen …</p>';
    const ang = l.filter((e) => e.status === 'angefangen'), ver = l.filter((e) => e.status === 'versendet');
    const bild = (e) => (e.thumb ? `<img src="${e.thumb}" alt="">` : ICON.pdf);
    const rowA = (e) => `<div class="arow">${bild(e)}<div class="ainfo"><b>${esc(e.titel || 'Noch ohne Namen')}</b>
      <small>${e.seiten || 1} Seite(n) · angefangen ${fmtZeit(e.erstellt)}</small>
      <div class="abtn"><button class="primary" data-auf="${esc(e.id)}">Weitermachen</button><button class="danger" data-weg="${esc(e.id)}">${ICON.trash} Löschen</button></div></div></div>`;
    const rowV = (e) => `<div class="arow">${bild(e)}<div class="ainfo"><b>${esc(e.titel || 'Ohne Namen')}</b>
      <small>${esc(e.bereich || '')}${e.bereich ? ' · ' : ''}versendet ${fmtZeit(e.versendetAm)}</small>
      ${e.an && e.an.length ? `<small>an: ${esc(e.an.join(', '))}</small>` : ''}
      <div class="abtn"><button data-zeig="${esc(e.id)}">Ansehen</button><button data-auf="${esc(e.id)}">Nochmal senden</button><button class="danger" data-weg="${esc(e.id)}" aria-label="Löschen">${ICON.trash}</button></div></div></div>`;
    return `
    <p class="hint small">Das Archiv liegt nur auf diesem Handy. Angefangene Dokumente werden automatisch gesichert.</p>
    <h2>Angefangen (${ang.length})</h2>
    ${ang.length ? ang.map(rowA).join('') : '<p class="empty small">Nichts angefangen.</p>'}
    <h2>Versendet (${ver.length})</h2>
    ${ver.length ? ver.map(rowV).join('') : '<p class="empty small">Noch nichts versendet.</p>'}
    ${ver.length ? `<button class="wide danger" id="a-allever">${ICON.trash} Alle versendeten löschen</button>` : ''}`;
  },
  bind(root) {
    if (!S.archivListe) { zaehlen(); return; }
    $$('[data-auf]', root).forEach((b) => b.addEventListener('click', () => ausArchivOeffnen(b.dataset.auf).catch((e) => toast('Öffnen ging nicht: ' + (e.message || e)))));
    $$('[data-zeig]', root).forEach((b) => b.addEventListener('click', () => {
      const e = S.archivListe.find((x) => x.id === b.dataset.zeig);
      if (e && e.pdf) pdfZeigen(e.pdf);
    }));
    $$('[data-weg]', root).forEach((b) => b.addEventListener('click', async () => {
      const e = S.archivListe.find((x) => x.id === b.dataset.weg);
      if (!confirm(`„${(e && e.titel) || 'Dokument'}“ aus dem Archiv löschen? Das kann man nicht rückgängig machen.`)) return;
      if (S.docId === b.dataset.weg) neuesDokument(false);
      await Archiv.del(b.dataset.weg).catch(() => {});
      toast('Gelöscht.'); zaehlen();
    }));
    const alle = $('#a-allever', root);
    if (alle) alle.onclick = async () => {
      if (!confirm('Alle versendeten Dokumente aus dem Archiv löschen? Das kann man nicht rückgängig machen.')) return;
      await Archiv.delVersendet().catch(() => {});
      toast('Versendete gelöscht.'); zaehlen();
    };
  },
};

VIEWS.pages = {
  title: () => (S.importPdf ? 'PDF' : 'Seiten'),
  html() {
    if (S.importPdf) {
      const p = S.importPdf;
      return `
      <div class="card pdfcard">${p.thumb ? `<img src="${p.thumb}" alt="Vorschau erste Seite">` : ICON.pdf}
        <div><b>${esc(p.name)}</b><small>${p.seiten ? p.seiten + ' Seite(n) · ' : ''}${Math.round(p.bytes.length / 1024)} KB</small>
        <small>Das PDF wird unverändert verschickt, nur richtig benannt.</small></div></div>
      <div class="row2"><button id="p-other">Anderes PDF</button><button id="p-drop">${ICON.trash} Verwerfen</button></div>
      <button class="primary wide" id="p-next">Weiter</button>`;
    }
    const thumbs = S.pages.map((p, i) => `
      <div class="thumb" data-i="${i}">
        ${p.thumb ? `<img src="${p.thumb}" alt="Seite ${i + 1}">` : '<div class="busy">wird bearbeitet …</div>'}
        <span class="num">${i + 1}</span>
        <button class="del" data-del="${i}" aria-label="Seite ${i + 1} löschen">${ICON.x}</button>
      </div>`).join('');
    return `
    ${S.pages.length ? `<div class="pages-grid">${thumbs}</div><p class="hint small">Seite antippen zum Zuschneiden oder Drehen.</p>`
      : '<p class="empty">Noch keine Seite. Tippe auf „Foto aufnehmen“.</p>'}
    <div class="row2"><button class="${S.pages.length ? '' : 'primary'}" id="p-cam">${ICON.cam} Foto aufnehmen</button><button id="p-gal">${ICON.img} Aus Fotos</button></div>
    ${S.pages.length ? `<button class="primary wide" id="p-next">Weiter</button>
      <button class="wide danger" id="p-drop">${ICON.trash} Dokument verwerfen</button>` : ''}`;
  },
  bind(root) {
    if (S.importPdf) {
      $('#p-other', root).onclick = () => $('#pdfin').click();
    } else {
      $('#p-cam', root).onclick = () => $('#cam').click();
      $('#p-gal', root).onclick = () => $('#gal').click();
      $$('.thumb', root).forEach((t) => t.addEventListener('click', (e) => {
        if (e.target.closest('.del')) return;
        const p = S.pages[+t.dataset.i];
        if (p && p.thumb) openEditor(p);
      }));
      $$('[data-del]', root).forEach((b) => b.addEventListener('click', () => {
        if (!confirm('Diese Seite löschen?')) return;
        S.pages.splice(+b.dataset.del, 1); S.pdf = null; if (S.doc) S.doc.auto = null; render(); sichernBald();
      }));
    }
    const drop = $('#p-drop', root);
    if (drop) drop.onclick = () => dokumentVerwerfen();
    const nx = $('#p-next', root);
    if (nx) nx.onclick = () => {
      if (!S.importPdf && S.pages.some((p) => !p.jpeg)) return toast('Einen Moment, die Seiten werden noch bearbeitet.');
      if (!S.doc) S.doc = neuesDoc();
      go('details');
      if (!S.doc.auto) auslesen();
    };
  },
};

// Angefangenes Dokument komplett löschen (Seiten, PDF, Angaben) – nach Rückfrage
function dokumentVerwerfen() {
  if (!confirm('Angefangenes Dokument löschen? Die Fotos bzw. das PDF und die Angaben dazu sind dann weg.')) return;
  const id = S.nurAnsicht ? null : S.docId;
  neuesDokument(false);
  if (id) Archiv.del(id).then(zaehlen).catch(() => {});
  resetTo('home');
  toast('Dokument gelöscht.');
}

function neuesDoc() {
  return { bereichId: '', jahr: String(new Date().getFullYear()), datum: '', bez: '', fname: '', an: new Set(), touched: {}, auto: null };
}
// Dateiname ohne .pdf: selbst geändert oder automatisch gebildet
function docBase(d) {
  if (d.fname && d.fname.trim()) return clean(d.fname).replace(/\.pdf$/i, '').trim();
  return fileBase(d.jahr, d.bez);
}

function waehleBereich(id) {
  const d = S.doc, b = bereich(id);
  d.bereichId = id;
  d.an = new Set(resolveAn(b));
  if (b && b.bez && !d.touched.bez) d.bez = b.bez;
}

/* ---- automatisch auslesen ---- */
async function auslesen() {
  const d = S.doc;
  if (!d) return;
  d.auto = { status: 'laeuft', progress: 0, res: null, msg: '' };
  rerenderDetails();
  try {
    let text = '';
    if (S.importPdf) {
      text = S.importPdf.text || '';
      if (text.replace(/\s/g, '').length < 30 && S.importPdf.canvas) {
        text = await Erkennung.ocr(S.importPdf.canvas, (p) => { d.auto.progress = p; updateProgress(); });
      }
    } else if (S.pages[0] && S.pages[0].jpeg) {
      const c = await jpegToCanvas(S.pages[0].jpeg);
      text = await Erkennung.ocr(Scan.forOcr(c), (p) => { d.auto.progress = p; updateProgress(); });
      Scan.free(c);
    }
    if (S.doc !== d) return;
    const res = Erkennung.analyze(text, cfg);
    d.auto = { status: 'fertig', res };
    if (res.bereichId && bereich(res.bereichId) && !d.touched.bereich) waehleBereich(res.bereichId);
    if (res.bez && !d.touched.bez) d.bez = res.bez;
    if (res.datum && !d.touched.datum) d.datum = res.datum;
    if (res.jahr && !d.touched.jahr) d.jahr = res.jahr;
  } catch (e) {
    if (S.doc !== d) return;
    d.auto = { status: 'fehler', msg: e && e.message ? e.message : String(e) };
  }
  rerenderDetails();
  sichernBald();
}
function rerenderDetails() { if (S.view === 'details') render(); }
function updateProgress() {
  const el = $('#auto-prog');
  if (el && S.doc && S.doc.auto) el.textContent = Math.round((S.doc.auto.progress || 0) * 100) + ' %';
}
function jpegToCanvas(bytes) {
  return new Promise((ok, err) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url); ok(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); err(new Error('Bild konnte nicht gelesen werden.')); };
    img.src = url;
  });
}

function autoBox() {
  const a = S.doc.auto;
  if (!a) return '';
  if (a.status === 'laeuft') return `<div class="box info">${ICON.scan}<span>Bescheinigung wird gelesen … <b id="auto-prog">${Math.round((a.progress || 0) * 100)} %</b><small>Das passiert nur auf diesem Handy. Beim ersten Mal dauert es etwas länger.</small></span></div>`;
  if (a.status === 'fehler') return `<div class="box warn">Automatisches Lesen hat nicht geklappt. Bitte die Angaben selbst eintragen.<small>${esc(a.msg)}</small></div>`;
  const r = a.res || {};
  const got = [r.datum && 'Datum', r.bez && 'Name', r.bereichId && 'Bereich'].filter(Boolean);
  let h = got.length
    ? `<div class="box ok">${ICON.check}<span>Automatisch gelesen: ${got.join(', ')}.<small>Bitte kurz prüfen.</small></span></div>`
    : '<div class="box warn">Auf dem Foto wurde nichts Passendes erkannt. Bitte die Angaben selbst eintragen.</div>';
  if (r.nameOk === false) h += `<div class="box warn">Dein Nachname „${esc(cfg.profile.nachname)}“ wurde auf der Bescheinigung nicht gefunden. Ist es die richtige Bescheinigung?</div>`;
  return h;
}

VIEWS.details = {
  title: 'Angaben prüfen',
  html() {
    const d = S.doc;
    const chips = cfg.bereiche.filter((b) => !b.ohneDok).map((b) => `<button type="button" class="chip ${d.bereichId === b.id ? 'on' : ''}" data-b="${esc(b.id)}">${esc(b.name)}</button>`).join('');
    const needDate = [...d.an].some((id) => { const c = contact(id); return c && c.mode === 'text'; });
    return `
    ${autoBox()}
    <div class="field"><span>Bereich</span><div class="chips">${chips}</div></div>
    <div class="grid2">
      <label class="field"><span>Datum der Schulung${needDate ? '' : ' <i>(optional)</i>'}</span><input type="date" id="d-datum" value="${esc(d.datum)}"></label>
      <label class="field"><span>Jahr</span><input id="d-jahr" inputmode="numeric" maxlength="4" value="${esc(d.jahr)}"></label>
    </div>
    <label class="field"><span>Name der Bescheinigung</span><input id="d-bez" value="${esc(d.bez)}" placeholder="RS Fortbildung" autocomplete="off"></label>
    <div class="field"><span class="fhead">Dateiname <button type="button" class="linkbtn" id="d-fauto" ${d.fname ? '' : 'hidden'}>Automatisch</button></span>
      <div class="fname"><textarea id="d-fname" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false">${esc(docBase(d))}</textarea><span>.pdf</span></div>
      <small class="hint" id="d-fhint">${d.fname ? 'Selbst geändert.' : 'Wird automatisch gebildet – du kannst ihn hier ändern.'}</small></div>
    <div class="field"><span>Empfänger</span><div class="rcps">${recipientList(d.an, 'dr')}</div></div>
    <p class="err" id="err" hidden></p>
    <button class="primary wide" id="d-next">Weiter zum Senden</button>`;
  },
  bind(root) {
    const d = S.doc;
    const fn = $('#d-fname', root);
    const upd = () => {
      if (!d.fname && document.activeElement !== fn) fn.value = fileBase(d.jahr, d.bez);
      $('#d-fauto', root).hidden = !d.fname;
      $('#d-fhint', root).textContent = d.fname ? 'Selbst geändert.' : 'Wird automatisch gebildet – du kannst ihn hier ändern.';
      sichernBald();
    };
    fn.addEventListener('input', () => {
      const v = fn.value.replace(/[\r\n]+/g, ' ');
      if (v !== fn.value) fn.value = v;
      d.fname = v.trim() === fileBase(d.jahr, d.bez) ? '' : v;
      upd();
    });
    fn.addEventListener('blur', () => { if (!d.fname) fn.value = fileBase(d.jahr, d.bez); });
    $('#d-fauto', root).onclick = () => { d.fname = ''; fn.value = fileBase(d.jahr, d.bez); upd(); };
    $$('.chip', root).forEach((c) => c.addEventListener('click', () => { d.touched.bereich = true; waehleBereich(c.dataset.b); render(); }));
    $('#d-datum', root).addEventListener('change', (e) => {
      d.datum = e.target.value; d.touched.datum = true;
      if (d.datum) { d.jahr = d.datum.slice(0, 4); $('#d-jahr', root).value = d.jahr; }
      upd();
    });
    $('#d-jahr', root).addEventListener('input', (e) => { d.jahr = e.target.value.replace(/\D/g, '').slice(0, 4); d.touched.jahr = true; upd(); });
    $('#d-bez', root).addEventListener('input', (e) => { d.bez = e.target.value; d.touched.bez = true; upd(); });
    $$('.rcps input', root).forEach((cb) => cb.addEventListener('change', () => {
      if (cb.checked) d.an.add(cb.dataset.c); else d.an.delete(cb.dataset.c);
      render();
    }));
    upd();
    $('#d-next', root).onclick = async () => {
      if (!/^\d{4}$/.test(d.jahr)) return showErr('Bitte das Jahr vierstellig eintragen, z. B. 2026.');
      if (!clean(d.bez)) return showErr('Bitte den Namen der Bescheinigung eintragen.');
      if (!docBase(d)) return showErr('Bitte einen Dateinamen eintragen.');
      if (!d.an.size) return showErr('Bitte mindestens einen Empfänger anhaken.');
      const needDate = [...d.an].some((id) => { const c = contact(id); return c && c.mode === 'text'; });
      if (needDate && !d.datum) return showErr('Bitte das Datum der Schulung eintragen – es steht im Text an den Teamleiter.');
      const btn = $('#d-next', root);
      btn.disabled = true; btn.textContent = 'PDF wird erstellt …';
      try {
        await pdfErstellen();
        sendVorbereiten();
        go('send');
      } catch (e) {
        btn.disabled = false; btn.textContent = 'Weiter zum Senden';
        showErr('Das PDF konnte nicht erstellt werden: ' + (e.message || e));
      }
    };
  },
};

async function pdfErstellen() {
  const d = S.doc;
  const base = docBase(d);
  let bytes;
  if (S.importPdf) bytes = S.importPdf.bytes;
  else bytes = PDF.build(S.pages.map((p) => ({ bytes: p.jpeg, w: p.w, h: p.h })));
  if (S.pdf && S.pdf.url) URL.revokeObjectURL(S.pdf.url);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  S.pdf = { bytes, base, name: base + '.pdf', url: URL.createObjectURL(blob), size: bytes.length };
}

function textVars(extra) {
  const p = cfg.profile;
  return Object.assign({ vorname: p.vorname, nachname: p.nachname, nr: p.nr }, extra);
}

function sendVorbereiten() {
  const d = S.doc, b = bereich(d.bereichId);
  const list = [...d.an].map(contact).filter(Boolean);
  const A = list.filter((c) => c.mode !== 'text');
  const T = list.filter((c) => c.mode === 'text');
  const text = fill((b && b.text) || TEXT_DOK, textVars({ datum: fmtDate(d.datum), jahr: d.jahr, bezeichnung: clean(d.bez), bereich: b ? b.name : '', fahrzeug: '' }));
  const groups = [];
  if (A.length) groups.push({ to: A, withText: false, text: '', done: false });
  if (T.length) groups.push({ to: T, withText: true, text, done: false });
  S.send = { groups };
}

VIEWS.send = {
  title: 'Senden',
  html() {
    const gs = S.send.groups;
    const kb = Math.round(S.pdf.size / 1024);
    const seiten = S.importPdf ? (S.importPdf.seiten || '?') : S.pages.length;
    const fileShare = canShareFiles();
    return `
    <div class="card pdfcard">${ICON.pdf}<div><b class="fname">${esc(S.pdf.name)}</b><small>${seiten} Seite(n) · ${kb} KB</small></div>
      <a href="${S.pdf.url}" target="_blank" rel="noopener" class="link">Ansehen</a></div>
    <div class="box info small">${fileShare
      ? 'Auf „Mail öffnen“ tippen und im Teilen-Menü dein Mail-Programm wählen. Die Adressen sind dann kopiert: im Feld „An“ lange tippen und „Einsetzen“ wählen.'
      : 'Dieses Gerät kann Dateien nicht direkt teilen. Das PDF wird heruntergeladen und das Mail-Programm geöffnet – bitte das PDF dort anhängen.'}</div>
    ${gs.length > 1 ? '<p class="hint small">Die Empfänger bekommen unterschiedliche Mails, deshalb zwei Mails nacheinander.</p>' : ''}
    ${gs.map((g, i) => `
      <div class="card mail ${g.done ? 'done' : ''}">
        <div class="mh"><b>Mail ${i + 1} von ${gs.length}</b>${g.done ? '<span class="okt">✓ an Mail übergeben</span>' : tag(g.withText ? 'text' : 'anhang')}</div>
        <div class="to">An: ${g.to.map((c) => esc(c.name)).join(', ')}</div>
        ${g.withText ? `<textarea id="g-text-${i}" data-g="${i}" rows="7">${esc(g.text)}</textarea>` : ''}
        <button class="${g.done ? '' : 'primary'} wide" data-open="${i}">${ICON.mail} ${g.done ? 'Nochmal öffnen' : 'Mail öffnen'}</button>
      </div>`).join('')}
    <button class="primary wide" id="s-archiv">${ICON.check} Versendet – ins Archiv</button>
    <button class="wide" id="s-spaeter">Später weitermachen</button>
    <p class="hint small">„Später weitermachen“: Das Dokument bleibt unter Archiv → Angefangen.</p>`;
  },
  bind(root) {
    $$('textarea[data-g]', root).forEach((t) => t.addEventListener('input', () => { S.send.groups[+t.dataset.g].text = t.value; }));
    $$('[data-open]', root).forEach((b) => b.addEventListener('click', () => mailOeffnen(S.send.groups[+b.dataset.open])));
    $('#s-archiv', root).onclick = () => alsVersendet();
    $('#s-spaeter', root).onclick = () => { const war = S.nurAnsicht; neuesDokument(); resetTo('home'); toast(war ? 'Bleibt unter Archiv → Versendet.' : 'Unter Archiv → Angefangen gespeichert.'); };
  },
};

function canShareFiles() {
  try {
    const f = new File([new Uint8Array([37])], 't.pdf', { type: 'application/pdf' });
    return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] }));
  } catch (e) { return false; }
}

function mailtoUrl(to, subject, body) {
  return 'mailto:' + to.map((e) => encodeURIComponent(e).replace(/%40/g, '@')).join(',') +
    '?subject=' + encodeURIComponent(subject) + (body ? '&body=' + encodeURIComponent(body.replace(/\r?\n/g, '\r\n')) : '');
}

function mailOeffnen(g) {
  const adressen = [...new Set(g.to.flatMap(mails))];
  const subject = S.pdf.base;
  if (canShareFiles()) {
    copyText(adressen.join(', '));
    const file = new File([S.pdf.bytes], S.pdf.name, { type: 'application/pdf' });
    const data = { files: [file], title: subject };
    if (g.withText) data.text = g.text;
    navigator.share(data).then(() => { g.done = true; render(); }).catch((err) => {
      if (err && err.name === 'AbortError') return;
      if (err && err.name === 'NotAllowedError') { toast('Bitte nochmal auf „Mail öffnen“ tippen.'); return; }
      toast('Teilen ging nicht: ' + (err && err.message ? err.message : err));
    });
    toast('Adressen kopiert – im Feld „An“ einsetzen.', 4000);
  } else {
    const a = document.createElement('a');
    a.href = S.pdf.url; a.download = S.pdf.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { location.href = mailtoUrl(adressen, subject, g.withText ? g.text : ''); }, 400);
    g.done = true;
    render();
    toast('PDF heruntergeladen – bitte in der Mail anhängen.', 4500);
  }
}

/* ---- Nur melden ---- */
VIEWS.melden = {
  title: 'Nur melden',
  html() {
    const opts = cfg.bereiche.filter((b) => b.ohneDok);
    if (!S.melden) {
      const b0 = opts[0];
      S.melden = { bereichId: b0 ? b0.id : '', datum: todayIso(), fahrzeug: '', was: '', text: '', edited: false, an: new Set(resolveAn(b0)) };
    }
    const m = S.melden, b = bereich(m.bereichId);
    if (!m.edited) m.text = meldeText();
    if (!opts.length) return '<p class="empty">Es gibt keinen Bereich „ohne Dokument“. Lege einen in den Einstellungen an.</p>';
    return `
    <div class="field"><span>Was möchtest du melden?</span>
      <div class="rcps">${opts.map((o) => `<label class="rcp"><input type="radio" name="mb" value="${esc(o.id)}" ${o.id === m.bereichId ? 'checked' : ''}><span class="rn">${esc(o.name)}</span></label>`).join('')}</div></div>
    ${b && b.frage ? `<div class="field"><span>${esc(b.frage)}</span>
      <input id="m-was" value="${esc(m.was)}" placeholder="${esc((b.vorschlaege || [])[0] || '')}" autocomplete="off">
      ${(b.vorschlaege || []).length ? `<div class="chips sugg">${b.vorschlaege.map((v) => `<button type="button" class="chip ${m.was === v ? 'on' : ''}" data-was="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''}</div>` : ''}
    <div class="grid2">
      <label class="field"><span>Datum</span><input type="date" id="m-datum" value="${esc(m.datum)}"></label>
      ${b && b.fahrzeug ? `<label class="field"><span>Fahrzeug</span><input id="m-fz" value="${esc(m.fahrzeug)}" placeholder="HLF 20" autocomplete="off"></label>` : '<div></div>'}
    </div>
    <div class="field"><span>Empfänger</span><div class="rcps">${recipientList(m.an, 'mr', true)}</div></div>
    <label class="field"><span>Text</span><textarea id="m-text" rows="7">${esc(m.text)}</textarea></label>
    <p class="err" id="err" hidden></p>
    <button class="primary wide" id="m-send">${ICON.mail} Mail öffnen</button>
    <p class="hint small">Ohne Anhang ist alles vorausgefüllt: Adresse, Betreff und Text.</p>`;
  },
  bind(root) {
    const m = S.melden;
    if (!m) return;
    $$('input[name=mb]', root).forEach((r) => r.addEventListener('change', () => {
      m.bereichId = r.value; m.an = new Set(resolveAn(bereich(r.value))); m.edited = false; m.was = ''; render();
    }));
    const was = $('#m-was', root);
    const textNeu = () => { if (!m.edited) { m.text = meldeText(); $('#m-text', root).value = m.text; } };
    if (was) was.addEventListener('input', () => {
      m.was = was.value; textNeu();
      $$('[data-was]', root).forEach((x) => x.classList.toggle('on', x.dataset.was === m.was));
    });
    $$('[data-was]', root).forEach((ch) => ch.addEventListener('click', () => {
      m.was = ch.dataset.was; was.value = m.was; textNeu();
      $$('[data-was]', root).forEach((x) => x.classList.toggle('on', x === ch));
    }));
    const dt = $('#m-datum', root);
    if (dt) dt.addEventListener('change', () => { m.datum = dt.value; if (!m.edited) { m.text = meldeText(); $('#m-text', root).value = m.text; } });
    const fz = $('#m-fz', root);
    if (fz) fz.addEventListener('input', () => { m.fahrzeug = fz.value; if (!m.edited) { m.text = meldeText(); $('#m-text', root).value = m.text; } });
    const tx = $('#m-text', root);
    if (tx) tx.addEventListener('input', () => { m.text = tx.value; m.edited = true; });
    $$('.rcps input[type=checkbox]', root).forEach((cb) => cb.addEventListener('change', () => { if (cb.checked) m.an.add(cb.dataset.c); else m.an.delete(cb.dataset.c); }));
    const send = $('#m-send', root);
    if (send) send.onclick = () => {
      const b = bereich(m.bereichId);
      if (!b) return showErr('Bitte auswählen, was du melden möchtest.');
      if (!m.datum) return showErr('Bitte das Datum eintragen.');
      if (b.fahrzeug && !m.fahrzeug.trim()) return showErr('Bitte das Fahrzeug eintragen.');
      if (b.frage && !m.was.trim()) return showErr(`Bitte ausfüllen: ${b.frage}`);
      const to = [...new Set([...m.an].map(contact).filter(hasMail).flatMap(mails))];
      if (!to.length) return showErr('Bitte mindestens einen Empfänger anhaken. Fehlt die Adresse, trage sie in den Einstellungen ein.');
      const subject = `${(b.frage && m.was.trim()) || b.name} am ${fmtDate(m.datum)}${b.fahrzeug && m.fahrzeug ? ' (' + m.fahrzeug.trim() + ')' : ''} – ${cfg.profile.vorname} ${cfg.profile.nachname}`;
      location.href = mailtoUrl(to, subject, m.text);
    };
  },
};
function meldeText() {
  const m = S.melden, b = bereich(m.bereichId);
  const bez = b && b.frage ? ((m.was || '').trim() || '…') : (b ? b.name : '');
  return fill(b ? b.text : '', textVars({ datum: fmtDate(m.datum), jahr: (m.datum || '').slice(0, 4), fahrzeug: (m.fahrzeug || '').trim() || '…', bereich: b ? b.name : '', bezeichnung: bez }));
}

/* ---- Einstellungen ---- */
VIEWS.settings = {
  title: 'Einstellungen',
  html() {
    const own = ownDirId();
    const anNamen = (b) => b.an.map((id) => (id === 'DIREKTION' ? 'eigene Direktion' : (contact(id) || {}).name)).filter(Boolean).join(', ') || '–';
    return `
    <h2>Meine Angaben</h2>
    ${profileFields()}
    <h2>E-Mail-Adressen</h2>
    ${tlFields()}
    <p class="err" id="err-tl" hidden></p>
    <h2>Adressbuch</h2>
    <div class="list">${cfg.contacts.map((c) => `
      <button class="li" data-contact="${esc(c.id)}"><span><b>${esc(c.name)}${c.id === own ? ' <em>deine</em>' : ''}</b><small>${c.email ? esc(c.email) : 'Adresse fehlt'}</small></span>${tag(c.mode)}</button>`).join('')}
    </div>
    <button class="wide" id="st-addc">+ Adresse hinzufügen</button>
    <h2>Bereiche</h2>
    <div class="list">${cfg.bereiche.map((b) => `
      <button class="li" data-bereich="${esc(b.id)}"><span><b>${esc(b.name)}</b><small>${b.ohneDok ? 'Nur melden' : 'Mit Dokument'} · an: ${esc(anNamen(b))}</small></span></button>`).join('')}
    </div>
    <button class="wide" id="st-addb">+ Bereich hinzufügen</button>
    <h2>Automatisch erkennen</h2>
    <p class="hint small">Steht das Stichwort auf der Bescheinigung, setzt die App den Namen und den Bereich. Mehrere Wörter mit „+“ verbinden. {G} wird durch die G-Nummern ersetzt (z. B. G25 G26.3).</p>
    <div class="list">${cfg.regeln.map((r) => `
      <button class="li" data-regel="${esc(r.id)}"><span><b>${esc(r.stichwort)}</b><small>→ ${esc(r.bez)} · ${esc((bereich(r.bereich) || {}).name || 'kein Bereich')}</small></span></button>`).join('')}
    </div>
    <button class="wide" id="st-addr">+ Regel hinzufügen</button>
    <h2>Zurücksetzen</h2>
    <button class="wide danger" id="st-reset">Vorgaben wiederherstellen</button>
    <p class="hint small">Setzt Bereiche und Erkennung auf die Vorgaben zurück. Deine Angaben und deine eingetragenen E-Mail-Adressen bleiben.</p>
    <p class="version">Version ${APP_VERSION} · Stand ${APP_STAND}</p>
    <p class="note">Alles bleibt auf diesem Handy. Angefangene und versendete Dokumente liegen nur hier im Archiv und lassen sich dort löschen.</p>`;
  },
  bind(root) {
    bindProfile(root);
    bindTl(root);
    $$('.tlbox .addrs', root).forEach((box) => box.addEventListener('change', () => { showErr(tlError(), 'err-tl'); }));
    $$('[data-contact]', root).forEach((b) => b.addEventListener('click', () => { S.editId = b.dataset.contact; go('contact'); }));
    $$('[data-bereich]', root).forEach((b) => b.addEventListener('click', () => { S.editId = b.dataset.bereich; go('bereich'); }));
    $$('[data-regel]', root).forEach((b) => b.addEventListener('click', () => { S.editId = b.dataset.regel; go('regel'); }));
    $('#st-addc', root).onclick = () => { S.editId = null; go('contact'); };
    $('#st-addb', root).onclick = () => { S.editId = null; go('bereich'); };
    $('#st-addr', root).onclick = () => { S.editId = null; go('regel'); };
    $('#st-reset', root).onclick = () => {
      if (!confirm('Adressen, Bereiche und Erkennung auf die Vorgaben zurücksetzen? Eigene Änderungen daran gehen verloren.')) return;
      const tlAlt = MEINE().map((id) => [id, (contact(id) || {}).email || '']);
      const d = vorgaben();
      cfg.contacts = d.contacts; cfg.bereiche = d.bereiche; cfg.regeln = d.regeln;
      tlAlt.forEach(([id, email]) => { if (email) contact(id).email = email; });
      save(); render(); toast('Vorgaben wiederhergestellt.');
    };
  },
};

VIEWS.contact = {
  title: () => (S.editId ? 'Adresse bearbeiten' : 'Neue Adresse'),
  html() {
    const c = S.editId ? contact(S.editId) : { name: '', email: '', mode: 'text' };
    return `
    <label class="field"><span>Name</span><input id="c-name" value="${esc(c.name)}" placeholder="Teamleiter Wache 5"></label>
    <div class="field"><span>E-Mail-Adressen</span>${addrInputs('c', c.email)}</div>
    <div class="field"><span>Art der Mail</span>
      <div class="seg" id="c-mode">
        <button type="button" data-m="anhang" class="${c.mode !== 'text' ? 'on' : ''}">Nur Anhang</button>
        <button type="button" data-m="text" class="${c.mode === 'text' ? 'on' : ''}">Mit Text</button>
      </div>
      <small class="hint">„Nur Anhang“: PDF ohne Text (z. B. Direktion). „Mit Text“: PDF plus kurzer Satz (z. B. Teamleiter).</small></div>
    <p class="err" id="err" hidden></p>
    <button class="primary wide" id="c-save">Speichern</button>
    ${S.editId ? '<button class="wide danger" id="c-del">Adresse löschen</button>' : ''}`;
  },
  bind(root) {
    bindAddrs($('.addrs', root), () => {});
    let mode = $('#c-mode .on', root).dataset.m;
    $$('#c-mode button', root).forEach((b) => b.addEventListener('click', () => { mode = b.dataset.m; $$('#c-mode button', root).forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#c-save', root).onclick = () => {
      const name = $('#c-name', root).value.trim(), email = readAddrs($('.addrs', root));
      if (!name) return showErr('Bitte einen Namen eintragen.');
      if (email && !hasMail({ email })) return showErr('Eine E-Mail-Adresse sieht nicht richtig aus.');
      if (S.editId) Object.assign(contact(S.editId), { name, email, mode });
      else cfg.contacts.push({ id: 'c-' + uid(), name, email, mode });
      save(); goBack(); toast('Gespeichert.');
    };
    const del = $('#c-del', root);
    if (del) del.onclick = () => {
      if (!confirm('Diese Adresse löschen?')) return;
      const id = S.editId;
      cfg.contacts = cfg.contacts.filter((c) => c.id !== id);
      cfg.bereiche.forEach((b) => { b.an = b.an.filter((x) => x !== id); });
      save(); goBack();
    };
  },
};

VIEWS.bereich = {
  title: () => (S.editId ? 'Bereich bearbeiten' : 'Neuer Bereich'),
  html() {
    const b = S.editId ? bereich(S.editId) : { name: '', ohneDok: false, fahrzeug: false, bez: '', an: ['gl13', 'DIREKTION'], text: TEXT_DOK };
    const opts = [{ id: 'DIREKTION', name: 'Eigene Direktion (Nord oder Süd, je nach deinen Angaben)' }]
      .concat(cfg.contacts.filter((c) => c.id !== 'dir-nord' && c.id !== 'dir-sued'))
      .concat(cfg.contacts.filter((c) => c.id === 'dir-nord' || c.id === 'dir-sued').map((c) => ({ id: c.id, name: c.name + ' (immer)' })));
    return `
    <label class="field"><span>Name des Bereichs</span><input id="b-name" value="${esc(b.name)}" placeholder="Wasserrettung"></label>
    <div class="field"><span>Art</span>
      <div class="seg" id="b-art">
        <button type="button" data-a="dok" class="${!b.ohneDok ? 'on' : ''}">Mit Dokument</button>
        <button type="button" data-a="melden" class="${b.ohneDok ? 'on' : ''}">Nur melden</button>
      </div></div>
    <label class="field" id="b-bez-f"><span>Vorschlag für „Name der Bescheinigung“ <i>(optional)</i></span><input id="b-bez" value="${esc(b.bez)}" placeholder="RS Fortbildung"></label>
    <label class="check" id="b-fz-f"><input type="checkbox" id="b-fz" ${b.fahrzeug ? 'checked' : ''}> Feld „Fahrzeug“ anzeigen</label>
    <div id="b-frage-f">
      <label class="field"><span>Freies Feld <i>(optional, z. B. „Welche Sitzung?“)</i></span><input id="b-frage" value="${esc(b.frage || '')}" placeholder="Welche Sitzung?"></label>
      <label class="field"><span>Vorschläge zum Antippen <i>(mit Komma trennen)</i></span><input id="b-vor" value="${esc((b.vorschlaege || []).join(', '))}" placeholder="Teamleitersitzung, Logistikersitzung">
        <small class="hint">Was eingetragen wird, steht im Text an der Stelle {bezeichnung}.</small></label>
    </div>
    <div class="field"><span>Geht an</span><div class="rcps">${opts.map((o) => `<label class="rcp"><input type="checkbox" data-an="${esc(o.id)}" ${b.an.includes(o.id) ? 'checked' : ''}><span class="rn">${esc(o.name)}</span></label>`).join('')}</div></div>
    <label class="field"><span>Text für Empfänger „mit Text“</span><textarea id="b-text" rows="7">${esc(b.text)}</textarea>
      <small class="hint">Platzhalter: {datum} {bezeichnung} {fahrzeug} {vorname} {nachname} {nr} {bereich}</small></label>
    <p class="err" id="err" hidden></p>
    <button class="primary wide" id="b-save">Speichern</button>
    ${S.editId ? '<button class="wide danger" id="b-del">Bereich löschen</button>' : ''}`;
  },
  bind(root) {
    let ohneDok = $('#b-art .on', root).dataset.a === 'melden';
    const sync = () => { $('#b-bez-f', root).hidden = ohneDok; $('#b-fz-f', root).hidden = !ohneDok; $('#b-frage-f', root).hidden = !ohneDok; };
    $$('#b-art button', root).forEach((b) => b.addEventListener('click', () => { ohneDok = b.dataset.a === 'melden'; $$('#b-art button', root).forEach((x) => x.classList.toggle('on', x === b)); sync(); }));
    sync();
    $('#b-save', root).onclick = () => {
      const name = $('#b-name', root).value.trim();
      if (!name) return showErr('Bitte einen Namen eintragen.');
      const an = $$('[data-an]', root).filter((x) => x.checked).map((x) => x.dataset.an);
      const data = {
        name, ohneDok, fahrzeug: ohneDok && $('#b-fz', root).checked, bez: ohneDok ? '' : $('#b-bez', root).value.trim(), an, text: $('#b-text', root).value,
        frage: ohneDok ? $('#b-frage', root).value.trim() : '',
        vorschlaege: ohneDok ? $('#b-vor', root).value.split(',').map((s) => s.trim()).filter(Boolean) : [],
      };
      if (S.editId) Object.assign(bereich(S.editId), data);
      else cfg.bereiche.push(Object.assign({ id: 'b-' + uid() }, data));
      save(); goBack(); toast('Gespeichert.');
    };
    const del = $('#b-del', root);
    if (del) del.onclick = () => {
      if (!confirm('Diesen Bereich löschen?')) return;
      cfg.bereiche = cfg.bereiche.filter((b) => b.id !== S.editId);
      save(); goBack();
    };
  },
};

VIEWS.regel = {
  title: () => (S.editId ? 'Regel bearbeiten' : 'Neue Regel'),
  html() {
    const r = S.editId ? cfg.regeln.find((x) => x.id === S.editId) : { stichwort: '', bez: '', bereich: '' };
    return `
    <label class="field"><span>Stichwort auf der Bescheinigung</span><input id="r-st" value="${esc(r.stichwort)}" placeholder="Rettungssanit" autocomplete="off">
      <small class="hint">Ein Teil des Wortes reicht, Groß-/Kleinschreibung egal. Mehrere Wörter mit „+“: alle müssen vorkommen.</small></label>
    <label class="field"><span>Name der Bescheinigung im Dateinamen</span><input id="r-bez" value="${esc(r.bez)}" placeholder="RS Fortbildung" autocomplete="off"></label>
    <label class="field"><span>Bereich</span><select id="r-ber"><option value="">– keiner –</option>${cfg.bereiche.filter((b) => !b.ohneDok).map((b) => `<option value="${esc(b.id)}" ${b.id === r.bereich ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
    <p class="err" id="err" hidden></p>
    <button class="primary wide" id="r-save">Speichern</button>
    ${S.editId ? '<button class="wide danger" id="r-del">Regel löschen</button>' : ''}`;
  },
  bind(root) {
    $('#r-save', root).onclick = () => {
      const data = { stichwort: $('#r-st', root).value.trim(), bez: $('#r-bez', root).value.trim(), bereich: $('#r-ber', root).value };
      if (!data.stichwort) return showErr('Bitte ein Stichwort eintragen.');
      if (!data.bez) return showErr('Bitte den Namen für den Dateinamen eintragen.');
      if (S.editId) Object.assign(cfg.regeln.find((x) => x.id === S.editId), data);
      else cfg.regeln.push(Object.assign({ id: uid() }, data));
      save(); goBack(); toast('Gespeichert.');
    };
    const del = $('#r-del', root);
    if (del) del.onclick = () => { if (!confirm('Diese Regel löschen?')) return; cfg.regeln = cfg.regeln.filter((x) => x.id !== S.editId); save(); goBack(); };
  },
};

/* ---------------- Fotos & PDF einlesen ---------------- */
async function addFiles(files, fromCam) {
  const list = [...files].filter((f) => f && f.type && f.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || ''));
  if (!list.length) return;
  if (S.view !== 'pages') go('pages');
  S.importPdf = null; S.pdf = null; if (S.doc) S.doc.auto = null;
  const neu = list.map((file) => ({ id: uid(), file, rot: 0, corners: null, mode: 'farbe', jpeg: null, w: 0, h: 0, thumb: null }));
  S.pages.push(...neu);
  render();
  if (fromCam && neu.length === 1) { openEditor(neu[0]); return; }
  for (const p of neu) {
    try {
      const src = await Scan.fileToCanvas(p.file, p.rot);
      p.corners = Scan.detectCorners(src);
      await processPage(p, src);
      Scan.free(src);
    } catch (e) {
      S.pages = S.pages.filter((x) => x !== p);
      toast(e.message || 'Bild konnte nicht gelesen werden.');
    }
    if (S.view === 'pages') render();
  }
}

async function processPage(p, src) {
  const c = Scan.render(src, p.corners, p.mode);
  p.jpeg = await Scan.toJpeg(c);
  p.w = c.width; p.h = c.height;
  p.thumb = Scan.thumb(c);
  Scan.free(c);
  S.pdf = null;
  sichernBald();
}

async function addPdf(file) {
  if (!file) return;
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name || '')) return toast('Bitte eine PDF-Datei wählen.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  neuesDokument();
  S.importPdf = { bytes, name: file.name || 'Dokument.pdf', seiten: 0, thumb: null, text: '', canvas: null };
  if (S.view !== 'pages') go('pages'); else render();
  try {
    const r = await Erkennung.pdfLesen(bytes);
    if (!S.importPdf || S.importPdf.bytes !== bytes) return;
    S.importPdf.seiten = r.seiten;
    S.importPdf.text = r.text;
    S.importPdf.canvas = r.bild;
    S.importPdf.thumb = Scan.thumb(r.bild, 300);
  } catch (e) {
    toast('Vorschau ging nicht – das PDF kann trotzdem verschickt werden.');
  }
  if (S.view === 'pages') render();
  sichernBald();
}

/* ---------------- Zuschneide-Editor ---------------- */
const E = { page: null, src: null, corners: null, rot: 0, mode: 'farbe', s: 1, drag: -1, w: 0, h: 0, breite: 0 };
const PAD = 22;

async function openEditor(p) {
  const ed = $('#editor');
  ed.hidden = false;
  document.body.classList.add('ed-offen');
  history.pushState({ ed: 1 }, '');
  E.page = p; E.src = null; E.drag = -1;
  $('#ed-busy').hidden = false;
  try {
    E.src = await Scan.fileToCanvas(p.file, p.rot);
  } catch (e) {
    closeEditor(); toast(e.message); S.pages = S.pages.filter((x) => x !== p); render(); return;
  }
  E.rot = p.rot;
  E.corners = (p.corners || Scan.detectCorners(E.src)).map((c) => c.slice());
  E.mode = p.mode;
  $('#ed-busy').hidden = true;
  syncMode();
  edLayout();
}
function closeEditor() {
  $('#editor').hidden = true;
  document.body.classList.remove('ed-offen');
  if (E.src) Scan.free(E.src);
  E.page = null; E.src = null;
  if (S.view === 'pages') render();
}
function syncMode() { $$('#ed-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === E.mode)); }

// Größe nur beim Öffnen, Drehen des Bildes oder Drehen des Handys neu berechnen –
// nicht, wenn auf Android nur die Adressleiste ein-/ausblendet (sonst "zoomt" das Bild beim Ziehen).
function edLayout() {
  if (!E.src) return;
  const stage = $('#ed-stage'), cv = $('#ed-canvas');
  const W = Math.max(50, stage.clientWidth - PAD * 2), H = Math.max(50, stage.clientHeight - PAD * 2);
  const s = Math.min(W / E.src.width, H / E.src.height);
  E.s = s;
  E.w = Math.round(E.src.width * s); E.h = Math.round(E.src.height * s);
  E.breite = window.innerWidth;
  const dpr = window.devicePixelRatio || 1;
  cv.width = (E.w + PAD * 2) * dpr; cv.height = (E.h + PAD * 2) * dpr;
  cv.style.width = E.w + PAD * 2 + 'px'; cv.style.height = E.h + PAD * 2 + 'px';
  edDraw();
}
function edDraw() {
  if (!E.src || !E.w) return;
  const cv = $('#ed-canvas');
  const s = E.s, cw = E.w, ch = E.h;
  const dpr = window.devicePixelRatio || 1;
  const x = cv.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, cw + PAD * 2, ch + PAD * 2);
  x.drawImage(E.src, PAD, PAD, cw, ch);
  const pts = E.corners.map(([a, b]) => [a * s + PAD, b * s + PAD]);
  x.beginPath();
  x.rect(PAD, PAD, cw, ch);
  x.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach((p) => x.lineTo(p[0], p[1])); x.closePath();
  x.fillStyle = 'rgba(0,0,0,.5)';
  x.fill('evenodd');
  x.beginPath();
  x.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach((p) => x.lineTo(p[0], p[1])); x.closePath();
  x.strokeStyle = '#f2a33a'; x.lineWidth = 2.5; x.stroke();
  pts.forEach((p, i) => {
    x.beginPath(); x.arc(p[0], p[1], E.drag === i ? 16 : 13, 0, Math.PI * 2);
    x.fillStyle = 'rgba(242,163,58,.35)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = '#f2a33a'; x.stroke();
  });
}

function edPos(e) {
  const r = $('#ed-canvas').getBoundingClientRect();
  return [(e.clientX - r.left - PAD) / E.s, (e.clientY - r.top - PAD) / E.s];
}
function setupEditor() {
  const cv = $('#ed-canvas');
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!E.src) return;
    const [px, py] = edPos(e);
    let best = -1, bd = Infinity;
    E.corners.forEach((c, i) => { const d = Math.hypot((c[0] - px) * E.s, (c[1] - py) * E.s); if (d < bd) { bd = d; best = i; } });
    if (bd > 70) return;
    E.drag = best;
    cv.setPointerCapture(e.pointerId);
    e.preventDefault();
    edDraw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (E.drag < 0) return;
    const [px, py] = edPos(e);
    E.corners[E.drag] = [Math.max(0, Math.min(E.src.width, px)), Math.max(0, Math.min(E.src.height, py))];
    edDraw();
  });
  const up = () => { if (E.drag >= 0) { E.drag = -1; edDraw(); } };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  // Handy gedreht: kurz warten, bis das Drehen fertig ist, dann neu aufbauen
  let rzT = null;
  const neuAufbauen = (immer) => {
    clearTimeout(rzT);
    rzT = setTimeout(() => {
      if ($('#editor').hidden || E.drag >= 0) return;
      if (immer || Math.abs(window.innerWidth - E.breite) > 20) edLayout();
    }, 350);
  };
  window.addEventListener('resize', () => neuAufbauen(false));
  window.addEventListener('orientationchange', () => neuAufbauen(true));
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', () => neuAufbauen(true));
  // Zoom-/Scroll-Gesten im Zuschneide-Fenster abfangen
  const ed = $('#editor');
  ed.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  ed.addEventListener('gesturestart', (e) => e.preventDefault());
  ed.addEventListener('dblclick', (e) => e.preventDefault());

  $('#ed-rot').onclick = () => {
    if (!E.src) return;
    const r = Scan.rotateCW(E.src, E.corners);
    Scan.free(E.src);
    E.src = r.canvas; E.corners = r.corners; E.rot = (E.rot + 1) % 4;
    edLayout();
  };
  $('#ed-full').onclick = () => { if (E.src) { E.corners = Scan.fullCorners(E.src); edDraw(); } };
  $('#ed-auto').onclick = () => { if (E.src) { E.corners = Scan.detectCorners(E.src); edDraw(); } };
  $$('#ed-mode button').forEach((b) => b.addEventListener('click', () => { E.mode = b.dataset.m; syncMode(); }));
  $('#ed-cancel').onclick = () => {
    const p = E.page;
    if (p && !p.jpeg) {
      // Neues Foto ohne Übernahme: trotzdem als ganzes Bild verwenden
      $('#ed-ok').click(); return;
    }
    history.back();
  };
  $('#ed-ok').onclick = async () => {
    const p = E.page;
    if (!p || !E.src) return;
    $('#ed-busy').hidden = false;
    p.rot = E.rot; p.corners = E.corners.map((c) => c.slice()); p.mode = E.mode;
    try { await processPage(p, E.src); } catch (e) { toast(e.message || 'Fehler beim Bearbeiten.'); }
    if (S.doc) S.doc.auto = null;
    $('#ed-busy').hidden = true;
    history.back();
  };
}

/* ---------------- Start ---------------- */
function init() {
  $('#back').onclick = () => history.back();
  $('#gear').onclick = () => go('settings');
  $('#cam').addEventListener('change', (e) => { addFiles(e.target.files, true); e.target.value = ''; });
  $('#gal').addEventListener('change', (e) => { addFiles(e.target.files, false); e.target.value = ''; });
  $('#pdfin').addEventListener('change', (e) => { addPdf(e.target.files[0]); e.target.value = ''; });
  setupEditor();
  history.replaceState({ v: S.view }, '');
  render();
  zaehlen();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hatteAlteVersion = !!navigator.serviceWorker.controller;
    let neuGeladen = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hatteAlteVersion || neuGeladen) return;
      neuGeladen = true;
      try { sessionStorage.setItem('neueVersion', '1'); } catch (e) { /* egal */ }
      if (!S.pages.length && !S.importPdf) location.reload();
    });
    navigator.serviceWorker.register('sw.js').then((reg) => reg.update()).catch(() => { /* offline-Funktion fehlt dann nur */ });
  }
  try {
    if (sessionStorage.getItem('neueVersion')) { sessionStorage.removeItem('neueVersion'); toast('Neue Version ' + APP_VERSION + ' geladen.', 4000); }
  } catch (e) { /* egal */ }
}
init();
