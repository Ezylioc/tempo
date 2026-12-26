'use strict';
/* Tempo : métronome et suivi de pratique. Tout est enregistré sur l'appareil,
   puis copié (si activé) dans un dépôt GitHub privé. */
(() => {
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const p2 = n => String(n).padStart(2, '0');
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('tempo.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tempo.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('tempo.' + k); } catch {} }
};
const duree = m => { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + p2(m % 60) : ''); };
// Un jour = un nombre entier, pour des calculs sans fuseau horaire.
const jourDe = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
const auj = () => jourDe(new Date());
const jTxt = j => new Date(j * 864e5).toISOString().slice(0, 10);
const jNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const lundi = j => j - (((j + 3) % 7) + 7) % 7;
const fmt = (j, o) => new Date(j * 864e5).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o });

/* ---------- icônes ---------- */
const P = {
  jouer: '<path d="M9 3h6l4 18H5zM12 16l5-10M7 16h10"/>', morceaux: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  suivi: '<path d="M5 20v-7M12 20V4M19 20V9"/>', reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  lire: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>', chrono: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', av: '<path d="M9 5l7 7-7 7"/>', ar: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  apprendre: '<path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>', ok: '<path d="M5 12l5 5 9-10"/>', son: '<path d="M4 9v6h4l5 4V5L8 9zM16 9c1.500 1.500 1.500 4.500 0 6"/>', photo: '<path d="M4 7h4l2-2h4l2 2h4v12H4z"/><circle cx="12" cy="13" r="3.500"/>',
  tourner: '<path d="M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5"/><rect x="8" y="12" width="11" height="8" rx="1.500"/>', lune: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>', defile: '<path d="M12 4v14M6 12l6 6 6-6"/>', tab: '<path d="M3 6h18M3 10h18M3 14h18M3 18h18"/><circle cx="9" cy="10" r="2.200" fill="currentColor"/><circle cx="15" cy="14" r="2.200" fill="currentColor"/>',
  feu: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 2-10z"/>', jour: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', cal: '<path d="M5 6h14v14H5zM5 10h14M9 3v4M15 3v4"/>'
};
const ico = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

/* ---------- données ---------- */
const CFG0 = { but: 20, repos: 1, theme: 'laiton', nuit: false, visuel: 'balancier', flash: false, auto: true, lier: false, eveil: true, outils: { sig: true, sub: true, son: true, train: true, timer: true }, feter: true, u: 0 };
const D = Object.assign({ v: 1, sessions: {}, songs: {}, defis: {}, accords: {}, cfg: {} }, LS.get('data', {}));
D.cfg = { ...CFG0, ...D.cfg, outils: { ...CFG0.outils, ...D.cfg.outils } };
const C = D.cfg;
let cache = null;
const TYPES = ['sessions', 'songs', 'defis', 'accords'];

/* ---------- accords ---------- */
const RACINES = { C: 'Do', 'C#': 'Do#', D: 'Ré', 'D#': 'Ré#', Eb: 'Mib', E: 'Mi', F: 'Fa', 'F#': 'Fa#', G: 'Sol', 'G#': 'Sol#', Ab: 'Lab', A: 'La', Bb: 'Sib', B: 'Si' };
const QUAL = { maj: ['', ' majeur', 'majeur'], m: ['m', ' mineur', 'mineur'], 7: ['7', ' 7', 'septieme'], maj7: ['maj7', ' majeur 7', 'septieme'], m7: ['m7', ' mineur 7', 'septieme'], 5: ['5', ' 5 (power chord)', 'puissance'], sus2: ['sus2', ' sus2', 'autre'], sus4: ['sus4', ' sus4', 'autre'], add9: ['add9', ' add9', 'autre'], '6/9': ['6/9', ' 6/9', 'autre'], 6: ['6', ' 6', 'autre'], dim: ['dim', ' diminué', 'autre'], aug: ['aug', ' augmenté', 'autre'] };
const FAM = { majeur: 'Majeurs', mineur: 'Mineurs', septieme: 'Septièmes', puissance: 'Power chords', autre: 'Autres' };
const famDe = a => (QUAL[a.q] || QUAL.maj)[2], nomEn = a => (RACINES[a.r] ? a.r : 'C') + (QUAL[a.q] || QUAL.maj)[0] + (a.var ? ` (${a.var})` : ''), nomFr = a => (RACINES[a.r] || 'Do') + (QUAL[a.q] || QUAL.maj)[1];
const codeDe = a => { const c = a.c.map(v => v < 0 ? 'x' : v); return c.join(c.some(v => v > 9) ? ' ' : ''); };
// racine, qualité, cases (grave vers aigu, -1 = ne pas jouer), doigts, cordes facultatives, note
const BASE = [['E', 'maj', [0, 2, 2, 1, 0, 0], '023100'], ['A', 'maj', [-1, 0, 2, 2, 2, 0], '001230'], ['D', 'maj', [-1, -1, 0, 2, 3, 2], '000132'], ['G', 'maj', [3, 2, 0, 0, 0, 3], '310004', [1], 'Index facultatif : l’annulaire peut étouffer la corde de La.'], ['C', 'maj', [-1, 3, 2, 0, 1, 0], '032010'], ['F', 'maj', [1, 3, 3, 2, 1, 1], '134211', [], 'Barré à la case 1.'],
  ['E', 'm', [0, 2, 2, 0, 0, 0], '023000'], ['A', 'm', [-1, 0, 2, 2, 1, 0], '002310'], ['D', 'm', [-1, -1, 0, 2, 3, 1], '000231'], ['B', 'm', [-1, 2, 4, 4, 3, 2], '013421', [], 'Barré à la case 2.'],
  ['E', '7', [0, 2, 0, 1, 0, 0], '020100'], ['A', '7', [-1, 0, 2, 0, 2, 0], '002030'], ['D', '7', [-1, -1, 0, 2, 1, 2], '000213'], ['G', '7', [3, 2, 0, 0, 0, 1], '320001'], ['C', '7', [-1, 3, 2, 3, 1, 0], '032410'], ['B', '7', [-1, 2, 1, 2, 0, 2], '021304'], ['F', 'maj7', [-1, -1, 3, 2, 1, 0], '003210'],
  ['E', '5', [0, 2, 2, -1, -1, -1], '012000'], ['A', '5', [-1, 0, 2, 2, -1, -1], '001200'], ['G', '5', [3, 5, 5, -1, -1, -1], '134000'], ['A', 'sus2', [-1, 0, 2, 2, 0, 0], '001200'], ['D', 'sus4', [-1, -1, 0, 2, 3, 3], '000134'], ['C', 'add9', [-1, 3, 2, 0, 3, 0], '021030'], ['D', '6/9', [2, 0, 2, 0, 0, 0], '203000']];
for (const [i, [ra, q, c, d, opt, note]] of BASE.entries()) { const id = 'b' + ra + (q === 'maj' ? '' : q.replace('/', '')); D.accords[id] ||= { id, r: ra, q, c, d: [...d].map(Number), opt: opt || [], note: note || '', appris: false, rang: i, u: 1 }; }
const accords = () => Object.values(D.accords).filter(a => !a.del).sort((a, b) => (a.rang ?? 99) - (b.rang ?? 99) || (a.cree || 0) - (b.cree || 0));
const accord = id => D.accords[id] && !D.accords[id].del ? D.accords[id] : null;
function schema(a, edit) { // cases affichées : 4, à partir de la case de départ
  const jouees = a.c.filter(v => v > 0), dep = edit ? a.dep || 1 : Math.max(...jouees, 0) <= 4 ? 1 : Math.min(...jouees), n = Math.max(4, Math.max(...jouees, 0) - dep + 1), X = i => 22 + i * 16, Y = v => 26 + (v - dep + .5) * 22, bas = 26 + n * 22;
  let h = `<path d="M22 26H102" stroke="var(--ink)" stroke-width="${dep === 1 ? 5 : 1.500}" stroke-linecap="square"/>`;
  for (let i = 1; i <= n; i++) h += `<path d="M22 ${26 + i * 22}H102" stroke="var(--ink)" stroke-width="1.200" opacity=".55"/>`;
  for (let i = 0; i < 6; i++) h += `<path d="M${X(i)} 26V${bas}" stroke="var(--ink)" stroke-width="1.200" opacity=".55"/>`;
  if (dep > 1) h += `<text x="6" y="41" font-size="13" font-weight="700" text-anchor="middle" fill="var(--ink)">${dep}</text>`;
  for (let f = 1; f <= 4; f++) { const m = a.d.map((d, i) => d === f && a.c[i] > 0 ? i : -1).filter(i => i >= 0); if (m.length > 1 && m.every(i => a.c[i] === a.c[m[0]]) && a.c[m[0]] >= dep) h += `<rect x="${X(m[0]) - 8}" y="${Y(a.c[m[0]]) - 8}" width="${X(m.at(-1)) - X(m[0]) + 16}" height="16" rx="8" fill="var(--main)" opacity=".5"/>`; }
  a.c.forEach((v, i) => {
    if (v <= 0) h += v ? `<path d="M${X(i) - 4} 10l8 8M${X(i) + 4} 10l-8 8" stroke="var(--hot)" stroke-width="2" stroke-linecap="round"/>` : `<circle cx="${X(i)}" cy="14" r="4.200" fill="none" stroke="var(--ink)" stroke-width="1.500"/>`;
    else if (v >= dep) { const o = (a.opt || []).includes(i); h += `<circle cx="${X(i)}" cy="${Y(v)}" r="8" fill="${o ? 'var(--bg)' : 'var(--main)'}" ${o ? 'stroke="var(--ink)" stroke-width="1.500" stroke-dasharray="3 2.500"' : ''}/><text x="${X(i)}" y="${Y(v) + 4}" text-anchor="middle" font-size="11.500" font-weight="800" fill="${o ? 'var(--ink)' : 'var(--on)'}">${a.d[i] || ''}</text>`; }
  });
  if (edit) for (let i = 0; i < 6; i++) for (let v = 0; v <= n; v++) h += `<rect data-i="${i}" data-c="${v ? v + dep - 1 : 0}" x="${X(i) - 8}" y="${v ? 26 + (v - 1) * 22 : 2}" width="16" height="${v ? 22 : 24}" fill="transparent"/>`;
  return `<svg viewBox="0 0 112 ${bas + 6}" role="img" aria-label="${esc(nomFr(a))}, ${codeDe(a)}">${h}</svg>`;
}
const vignette = (a, act) => `<button class="acc" data-act="${act}:${a.id}"><b>${esc(nomEn(a))}</b>${schema(a)}<small>${esc(nomFr(a).replace(' (power chord)', ''))}</small>${a.appris ? `<em>${ico('ok')}</em>` : ''}</button>`;

/* ---------- images (hors du stockage principal) ---------- */
const Img = {
  base: null, vues: {},
  ouvrir() { return this.base ||= new Promise((ok, ko) => { const q = indexedDB.open('tempo', 1); q.onupgradeneeded = () => q.result.createObjectStore('fichiers'); q.onsuccess = () => ok(q.result); q.onerror = () => { this.base = null; ko(q.error); }; }); },
  async op(mode, f) { const b = await this.ouvrir(); return new Promise((ok, ko) => { const t = b.transaction('fichiers', mode), q = f(t.objectStore('fichiers')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ko(t.error); }); },
  lire(id) { return this.vues[id] ? Promise.resolve(this.vues[id]) : this.op('readonly', s => s.get(id)).then(v => { if (v) this.vues[id] = v; return v; }); },
  async ecrire(id, url) { await this.op('readwrite', s => s.put(url, id)); this.vues[id] = url; },
  async reduire(f, cote = 480) { const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); const m = Math.min(i.naturalWidth, i.naturalHeight), t = Math.min(cote, m), c = document.createElement('canvas'); c.width = c.height = t; c.getContext('2d').drawImage(i, (i.naturalWidth - m) / 2, (i.naturalHeight - m) / 2, m, m, 0, 0, t, t); return c.toDataURL('image/jpeg', .82); } finally { URL.revokeObjectURL(u); } },
  poser(el) { for (const i of el.querySelectorAll('img[data-f]')) this.lire(i.dataset.f).then(u => { if (u) { i.src = u; i.hidden = false; } }).catch(() => {}); },
  utiles: () => [...new Set(chansons().flatMap(c => [c.pochette, ...tabDe(c)]).filter(id => /^f[a-z0-9]+$/.test(id || '')))]
};
const tabDe = c => Array.isArray(c?.tab) ? c.tab : [];
// Lien YouTube, sous toutes ses formes (partage, courte, mobile, Shorts), ramené à une adresse sûre. Vide si ce n'est pas une vidéo.
const videoYT = v => { const m = String(v || '').match(/(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtu\.be|youtube(?:-nocookie)?\.com)\/\S+/i); if (!m) return ''; try { const u = new URL(/^https?:/i.test(m[0]) ? m[0] : 'https://' + m[0]); if (!/(^|\.)(youtu\.be|youtube\.com|youtube-nocookie\.com)$/.test(u.hostname)) return ''; const id = u.hostname.endsWith('youtu.be') ? u.pathname.split('/')[1] : u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/]+)/) || [])[1], t = u.searchParams.get('t') || u.searchParams.get('start') || ''; return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube.com/watch?v=' + id + (/^[\dhms]+$/.test(t) ? '&t=' + t : '') : ''; } catch { return ''; } };
const capoDe = c => { const n = Math.round(+c?.capo); return n >= 1 && n <= 12 ? n : 0; };
const pochette = (c, t) => `<span class="poch" style="--t:${t}px">${ico('morceaux')}${c.pochette ? `<img data-f="${esc(c.pochette)}" alt="" hidden>` : ''}</span>`;
const JEUX = { acc: 'Accompagnement', solo: 'Solo', deux: 'Les deux' };
const jeuDe = c => JEUX[c.jeu] ? c.jeu : 'acc', accordsDe = c => [...new Set((c.lignes || []).map(l => l.a))].filter(accord);
const sauver = (sync = true) => {
  cache = null;
  if (!LS.set('data', D)) toast('Stockage plein ou bloqué : la séance n’est pas enregistrée.');
  if (sync) { LS.set('sale', true); Sync.bientot(); }
};
const mettre = (type, o) => { o.u = Date.now(); D[type][o.id] = o; sauver(); };
const enlever = (type, id) => { D[type][id] = { id, del: true, u: Date.now() }; sauver(); };
const regler = (k, v) => { C[k] = v; C.u = Date.now(); sauver(); };
// Répertoire : musiques à apprendre d'un côté, exercices de l'autre
const ETATS = { cours: 'En cours', envie: 'À apprendre', su: 'Maîtrisées' }, CATS = { technique: 'Technique', accords: 'Accords', gammes: 'Gammes', rythme: 'Rythme', autre: 'Autres' };
const genre = c => c.kind === 'exo' || c.kind === 'musique' ? c.kind : /araign|gamme|accord|chord|exo|exercice|techni|arp[eè]ge|hammer|pull|aller.retour|chromati/i.test(c.name) ? 'exo' : 'musique';
// Exercice sans tempo : le tempo déjà saisi reste gardé, il n'est simplement plus montré ni demandé.
const sansT = c => !!c && genre(c) === 'exo' && (c.st ?? /araign/i.test(c.name)), vueT = c => sansT(c) ? { ...c, best: 0, but: 0 } : c;
const CHG = { id: 'mchg', name: 'Changements d’accords', kind: 'exo', cat: 'accords', st: true, etat: 'cours', beats: 4, acc: [2, 1, 1, 1], sub: '1', best: 0, but: 0, depart: 0, note: '' };
const etatDe = c => ETATS[c.etat] ? c.etat : 'cours', catDe = c => CATS[c.cat] ? c.cat : 'technique';
const mmss = s => Math.floor(s / 60) + ':' + p2(s % 60);
function defis() { // changements d'accords, regroupés par enchaînement et ramenés à la minute
  const G = {}; for (const d of Object.values(D.defis).filter(d => !d.del && d.n > 0 && d.sec > 0).sort((a, b) => a.at - b.at)) { const pa = d.paire?.map(accord), nom = pa?.every(Boolean) ? pa.map(nomEn).join(' ↔ ') : d.nom || 'Accords', k = d.paire ? [...d.paire].sort().join('|') : String(nom).trim().toLowerCase(), v = Math.round(d.n * 60 / d.sec), g = G[k] ||= { nom, cle: k, paire: d.paire, pts: [], best: 0 }; g.pts.push([jNum(d.day), v]); g.best = Math.max(g.best, v); g.dernier = d; }
  return Object.values(G).sort((a, b) => b.dernier.at - a.dernier.at);
}
const chansons = () => Object.values(D.songs).filter(x => !x.del);
const nomDe = s => (s.song && D.songs[s.song] && !D.songs[s.song].del ? D.songs[s.song].name : s.what) || 'Séance libre';

/* ---------- statistiques ---------- */
const RANGS = ['Murmure', 'Adagio', 'Andante', 'Moderato', 'Allegro', 'Vivace', 'Presto', 'Prestissimo'];
const seuil = n => 20 * n * (n - 1); // minutes pour atteindre le niveau n
function serieDepuis(J, j, premier, saut) { // jours joués, avec C.repos jours de repos permis par semaine
  let n = 0, rates = 0, sem = null;
  if (saut && !J[j]) j--;
  for (; j >= premier; j--) {
    const l = lundi(j); if (l !== sem) { sem = l; rates = 0; }
    if (J[j]) n++; else if (++rates > C.repos) break;
  }
  return n;
}
function stats() {
  const t = auj(); if (cache && cache.t === t) return cache;
  const L = Object.values(D.sessions).filter(x => !x.del && x.min > 0 && /^\d{4}-\d\d-\d\d$/.test(x.day)).sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at);
  const J = {}, JT = {}, parChanson = {}; let total = 0;
  for (const s of L) { const j = jNum(s.day); J[j] = (J[j] || 0) + s.min; total += s.min; const k = s.song && D.songs[s.song] && !D.songs[s.song].del ? s.song : ''; (JT[j] ||= { musique: 0, exo: 0, libre: 0 })[k ? genre(D.songs[k]) : 'libre'] += s.min; if (k) { const c = parChanson[k] ||= { min: 0, n: 0, last: 0, pts: [] }; c.min += s.min; c.n++; c.last = Math.max(c.last, j); if (s.tempo) c.pts.unshift([j, s.tempo]); } }
  const jours = Object.keys(J).map(Number).sort((a, b) => a - b), premier = jours[0] ?? t;
  let record = 0; for (const j of jours) record = Math.max(record, serieDepuis(J, j, premier));
  const S = {}; for (const j of jours) { const l = lundi(j); S[l] = (S[l] || 0) + J[j]; }
  let niv = 1; while (total >= seuil(niv + 1)) niv++;
  const semPleine = Object.keys(S).some(l => [0, 1, 2, 3, 4, 5, 6].every(i => J[+l + i]));
  let retour = false; for (let i = 1; i < jours.length; i++) if (jours[i] - jours[i - 1] > 7) retour = true;
  const h = s => new Date(s.at).getHours();
  cache = { t, L, J, JT, total, parChanson, premier, record, niv, serie: serieDepuis(J, t, premier, true), jour: J[t] || 0, nJours: jours.length,
    maxS: Math.max(0, ...L.map(s => s.min)), maxJ: Math.max(0, ...Object.values(J)), maxSem: Math.max(0, ...Object.values(S)), semPleine, retour,
    matin: L.some(s => !s.main && h(s) >= 5 && h(s) < 8), soir: L.some(s => !s.main && (h(s) >= 22 || h(s) < 4)), sem: S[lundi(t)] || 0 };
  return cache;
}
const rang = n => RANGS[Math.min(RANGS.length - 1, Math.floor((n - 1) / 4))];
function badges() {
  const s = stats(), ch = chansons().filter(x => x.id !== CHG.id).map(vueT), chg = Math.max(0, ...defis().map(d => d.best)), finis = ch.filter(x => x.but && x.best >= x.but).length, gain = Math.max(0, ...ch.map(x => (x.best || 0) - (x.depart || x.best || 0)));
  const b = (id, sigle, nom, quoi, v, max) => ({ id, sigle, nom, quoi, v: Math.min(v, max), max, ok: v >= max });
  return [
    b('un', '1', 'Première note', 'Enregistrer une séance', s.L.length, 1),
    b('s3', '3 j', 'Lancé', 'Série de 3 jours', s.record, 3), b('s7', '7 j', 'Bien accroché', 'Série de 7 jours', s.record, 7),
    b('s30', '30 j', 'Rituel', 'Série de 30 jours', s.record, 30), b('s100', '100 j', 'Inarrêtable', 'Série de 100 jours', s.record, 100),
    b('h1', '1 h', 'Échauffé', '1 heure au total', Math.floor(s.total), 60), b('h10', '10 h', 'Mains sûres', '10 heures au total', Math.floor(s.total), 600),
    b('h50', '50 h', 'Endurant', '50 heures au total', Math.floor(s.total), 3000), b('h100', '100 h', 'Centenaire', '100 heures au total', Math.floor(s.total), 6000),
    b('long', '60', 'Grande scène', 'Une séance d’une heure', s.maxS, 60), b('plein', '7/7', 'Semaine pleine', 'Jouer du lundi au dimanche', +s.semPleine, 1),
    b('rep', '5', 'Répertoire', 'Ajouter 5 musiques ou exercices', ch.length, 5), b('c30', '30', 'Doigts agiles', '30 changements d’accords en 1 min', chg, 30), b('a5', '5', 'Vocabulaire', '5 accords appris', accords().filter(a => a.appris).length, 5), b('a15', '15', 'Polyglotte', '15 accords appris', accords().filter(a => a.appris).length, 15), b('c60', '60', 'Sans couture', '60 changements d’accords en 1 min', chg, 60), b('but', 'BPM', 'Dans le tempo', 'Atteindre le tempo visé d’un morceau', finis, 1),
    b('but5', '×5', 'Virtuose', 'Atteindre 5 tempos visés', finis, 5), b('g20', '+20', 'Accélération', 'Gagner 20 BPM sur un morceau', gain, 20),
    b('mat', '6 h', 'Lève-tôt', 'Jouer avant 8 h', +s.matin, 1), b('soir', '22 h', 'Noctambule', 'Jouer après 22 h', +s.soir, 1), b('ret', '↻', 'De retour', 'Reprendre après une pause', +s.retour, 1)
  ];
}

/* ---------- thèmes ---------- */
const TH = {
  laiton: ['Laiton', '#f6c62f', '#3a0d18', '#fff0c0', '#74192c', '#fff6da', '#b32413'], papier: ['Papier', '#ffffff', '#17171b', '#f0efec', '#17171b', '#ffffff', '#cf2a18'],
  rose: ['Velours', '#f6b8c3', '#3b1030', '#ffe4e8', '#5a1846', '#ffffff', '#a50f38'], nuit: ['Nuit', '#17151a', '#f4efe6', '#2a2630', '#ff6f52', '#2a0b05', '#ff8468'],
  lagon: ['Lagon', '#0b3b4a', '#eaf6f2', '#145265', '#ffd166', '#12303a', '#ffd166'], noir: ['Noir', '#000000', '#ffffff', '#1c1c1e', '#ffffff', '#000000', '#5fd9cc']
};
const sombre = matchMedia('(prefers-color-scheme:dark)');
function theme() {
  const k = C.nuit && sombre.matches ? 'nuit' : TH[C.theme] ? C.theme : 'laiton', t = TH[k], r = document.documentElement.style;
  ['--bg', '--ink', '--card', '--main', '--on', '--hot'].forEach((v, i) => r.setProperty(v, t[i + 1]));
  const n = ['nuit', 'lagon', 'noir'].includes(k); r.colorScheme = n ? 'dark' : 'light';
  (n ? ['#6cbcff', '#ffc65c', '#b9a0ff', '#ff9a76', '#6fd3a0'] : ['#0b5f8a', '#a3246f', '#5b3aa8', '#b32413', '#1c6b3a']).forEach((v, i) => r.setProperty('--c' + (i + 1), v));
  document.querySelector('meta[name=theme-color]').content = t[1];
}
sombre.addEventListener('change', theme);

/* ---------- métronome ---------- */
const M = Object.assign({ bpm: 90, beats: 4, acc: [2, 1, 1, 1], sub: '1', son: 'bois', vol: 85, decompte: false, song: null,
  ramp: { on: false, pas: 2, mes: 4, but: 120, fin: 'rester' }, muet: { on: false, mode: 'mesures', joue: 3, tait: 1, pct: 20 } }, LS.get('metro', {}));
const gardeM = () => LS.set('metro', M);
const SUBS = { 1: ['Aucune', '1', [0]], 2: ['Croches', '2', [0, 1 / 2]], s: ['Swing', 'Swing', [0, 2 / 3]], 3: ['Triolets', '3', [0, 1 / 3, 2 / 3]], 4: ['Doubles', '4', [0, .25, .5, .75]] };
const SONS = { bois: 'Bois', clic: 'Clic', bip: 'Bip', cloche: 'Cloche', batterie: 'Batterie' };
const NOMS = [[40, 'Grave'], [60, 'Largo'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [999, 'Prestissimo']];
const MIN = 20, MAX = 300;
let ctx, bus, bruit, ticker, on = false, tBeat = 0, beat = 0, bar = 0, nBeat = 0, bpmJeu = 90, depart = 90, file = [], verrou = null, muetFixe = false;

function audio() {
  if (ctx && ctx.state !== 'closed') return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  bruit = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .12), ctx.sampleRate);
  const c = bruit.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1;
  if (!ticker) { try { ticker = new Worker('tick.js'); ticker.onmessage = pompe; } catch { ticker = setInterval(pompe, 25); } }
}
function note(t, type, f0, f1, d, amp, sortie) {
  const g = ctx.createGain(); let src;
  if (type === 'bruit') { src = ctx.createBufferSource(); src.buffer = bruit; const f = ctx.createBiquadFilter(); f.type = f1 ? 'bandpass' : 'highpass'; f.frequency.value = f0; f.Q.value = f1 || .7; src.connect(f).connect(g); }
  else { src = ctx.createOscillator(); src.type = type; src.frequency.setValueAtTime(f0, t); if (f1 !== f0) src.frequency.exponentialRampToValueAtTime(f1, t + Math.min(d, .05)); src.connect(g); }
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + .0015); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  g.connect(sortie); src.start(t); src.stop(t + d + .02);
}
function son(t, n, k = M.son, s = bus) { // n : 2 accent, 1 temps, 0 subdivision, 3 décompte
  const a = [.32, .7, 1, .8][n];
  if (n === 3) return note(t, 'sine', 1560, 1560, .07, a, s);
  if (k === 'clic') return note(t, 'bruit', [2300, 3100, 4900][n], 2, .035, a * 1.8, s);
  if (k === 'bip') return note(t, 'sine', [660, 880, 1320][n], [660, 880, 1320][n], .085, a, s);
  if (k === 'cloche') { const f = [560, 560, 800][n]; note(t, 'square', f, f, .11, a * .3, s); return note(t, 'square', f * 1.48, f * 1.48, .09, a * .25, s); }
  if (k === 'batterie') { if (n === 2) return note(t, 'sine', 170, 48, .16, 1, s); if (n === 1) { note(t, 'triangle', 240, 180, .07, .45, s); return note(t, 'bruit', 2000, .8, .1, .6, s); } return note(t, 'bruit', 7500, 0, .035, .35, s); }
  note(t, 'triangle', [990, 1310, 1980][n], [620, 820, 1240][n], .06, a, s);
}
function pompe() {
  if (!on || !ctx || ctx.state !== 'running' || !bus) return;
  const now = ctx.currentTime, avance = document.hidden ? 1.6 : .14;
  if (tBeat < now - .02) tBeat = now + .06; // retour d'arrière-plan : on repart proprement
  while (tBeat < now + avance) {
    const compte = bar < 0;
    if (beat === 0 && bar > 0 && M.ramp.on && bar % M.ramp.mes === 0) {
      const but = M.ramp.but, sens = Math.sign(but - depart);
      if (sens && (but - bpmJeu) * sens > 0) bpmJeu = sens > 0 ? Math.min(but, bpmJeu + M.ramp.pas) : Math.max(but, bpmJeu - M.ramp.pas);
      else if (sens && M.ramp.fin === 'boucle') bpmJeu = depart;
    }
    const T = 60 / bpmJeu, a = M.acc[beat] ?? 1;
    const tait = !compte && M.muet.on && (M.muet.mode === 'mesures' ? bar % (M.muet.joue + M.muet.tait) >= M.muet.joue : Math.random() * 100 < M.muet.pct);
    file.push({ t: tBeat, i: beat, n: nBeat++, d: T, bpm: bpmJeu, bar, tait });
    if (compte) son(tBeat, 3);
    else if (a && !tait) SUBS[M.sub][2].forEach((p, i) => son(tBeat + p * T, i ? 0 : a));
    tBeat += T; if (++beat >= M.beats) { beat = 0; bar++; }
  }
}
const gain = () => (M.vol / 100) ** 2 * .9;
async function reveiller() {
  audio();
  if (ctx.state !== 'running') { await Promise.race([ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]);
    if (ctx.state !== 'running') { const vieux = ctx; ctx = null; audio(); vieux.close?.().catch(() => {}); await Promise.race([ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]); } }
}
function amorcer() {
  bus?.disconnect(); bus = ctx.createGain(); bus.gain.value = gain(); bus.connect(ctx.destination);
  beat = nBeat = 0; bar = M.decompte ? -1 : 0; file = []; tBeat = ctx.currentTime + .07;
}
async function lancer() {
  on = true; depart = bpmJeu = M.bpm; dessineJeu();
  if (C.auto) seanceGo(); if (S && !R) { S.metro = true; gardeS(); } noteTempo();
  await reveiller(); if (!on) return;
  amorcer(); pompe(); eveil(); requestAnimationFrame(image);
}
function arreter() {
  on = false; bus?.disconnect(); bus = null; file = [];
  if (M.ramp.on) poserTempo(M.bpm);
  if (C.lier) seancePause(); dessineJeu(); allume(-1); Vis.repos(); $('nom').textContent = nomTempo(); eveil();
}
async function eveil() { // écran allumé pendant le jeu ou une séance
  const veut = C.eveil && !document.hidden && (on || S?.since || Lecteur.id || (R && R.phase !== 'pause'));
  if (veut && !verrou) { try { verrou = await navigator.wakeLock.request('screen'); verrou.addEventListener('release', () => { verrou = null; }); } catch { verrou = null; } }
  else if (!veut && verrou) { verrou.release().catch(() => {}); verrou = null; }
}
const nomTempo = () => NOMS.find(n => M.bpm < n[0])[1];
function poserTempo(v) { M.bpm = clamp(Math.round(v) || M.bpm, MIN, MAX); $('bpm').textContent = M.bpm; if ($('k-bpm')) $('k-bpm').textContent = M.bpm; if ($('l-bpm')) $('l-bpm').textContent = M.bpm; if (!on) $('nom').textContent = nomTempo(); Vis.tempo(); gardeM(); }
function tempo(v) { poserTempo(v); bpmJeu = depart = M.bpm; noteTempo(); }
let allumé = -1;
function allume(i) { if (i === allumé) return; const b = $('beats').children; b[allumé]?.classList.remove('on'); b[i]?.classList.add('on'); allumé = i; }
let colonne = -1, flashN = -1, dernierB = 0;
function image() {
  if (!on) return; requestAnimationFrame(image);
  const fiche = !$('sheet').hidden && $('corps').querySelector('.strums.live');
  if (!ctx || document.hidden || (onglet !== 'jouer' && !fiche && !Lecteur.id)) return;
  const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  while (file.length > 1 && file[1].t <= now) file.shift();
  const e = file[0]; if (!e || e.t > now) return;
  const p = Math.min(1, (now - e.t) / e.d);
  if (fiche && e.bar >= 0) { const k = Math.floor((e.bar * M.beats + e.i + Math.min(p, .99)) * 2); if (k !== colonne) { colonne = k; for (const l of fiche.children) { const c = l.lastElementChild.children; for (let j = 0; j < c.length; j++) c[j].classList.toggle('la', j === k % c.length); } } }
  allume(p < .5 && !e.tait ? e.i : -1); Vis.bouge(e, p);
  if (e.n !== flashN) {
    flashN = e.n; if (Lecteur.id && !e.tait) $('l-point').animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.55)', opacity: .35 }], { duration: Math.min(260, e.d * 700), fill: 'forwards' });
    if (C.flash && !e.tait && !calme.matches) $('flash').animate([{ opacity: e.i ? .16 : .38 }, { opacity: 0 }], { duration: 160 });
    if (e.bpm !== dernierB) { dernierB = e.bpm; $('bpm').textContent = e.bpm; if (Lecteur.id) $('l-bpm').textContent = e.bpm; if (e.bpm !== M.bpm) { S && (S.hi = Math.max(S.hi || 0, e.bpm)); } Vis.tempo(e.bpm); }
    const m = M.muet.on && M.muet.mode === 'mesures', c = M.muet.joue + M.muet.tait;
    $('nom').textContent = e.bar < 0 ? 'Décompte' : m && e.bar % c >= M.muet.joue ? 'À toi, sans le clic' : M.ramp.on ? (e.bpm === M.ramp.but ? 'Tempo visé atteint' : `Vers ${M.ramp.but}, prochain palier dans ${M.ramp.mes - e.bar % M.ramp.mes} mes.`) : nomTempo();
  }
}
const calme = matchMedia('(prefers-reduced-motion:reduce)');

/* visuels */
const yDe = b => 52 + 180 * Math.log(b / MIN) / Math.log(MAX / MIN);
const Vis = {
  creer() {
    $('visuel').ariaHidden = R ? 'false' : 'true'; if (R) return Minuteur.dessine();
    if (C.visuel === 'cercle') {
      const n = M.beats, pts = [...Array(n)].map((_, i) => { const a = i / n * 2 * Math.PI - Math.PI / 2; return `<circle class="pt" cx="${160 + 128 * Math.cos(a)}" cy="${160 + 128 * Math.sin(a)}" r="${M.acc[i] === 2 ? 15 : M.acc[i] ? 11 : 6}" fill="var(--ink)"/>`; }).join('');
      $('visuel').innerHTML = `<svg viewBox="0 0 320 320"><circle cx="160" cy="160" r="128" fill="none" stroke="var(--line)" stroke-width="4"/>${pts}<g id="aig" style="transform-origin:160px 160px"><circle cx="160" cy="32" r="8" fill="var(--hot)" stroke="var(--bg)" stroke-width="3"/></g><circle id="coeur" cx="160" cy="160" r="82" fill="var(--main)" style="transform-origin:160px 160px"/><text id="num" x="160" y="190" text-anchor="middle" font-size="86" font-weight="800" fill="var(--on)">1</text></svg>`;
    } else if (C.visuel === 'minimal') {
      $('visuel').innerHTML = '<svg viewBox="0 0 320 200"><path d="M40 100h240" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/><path d="M160 76v48" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><circle id="bille" cx="160" cy="100" r="22" fill="var(--hot)"/></svg>';
    } else {
      const ech = [20, 40, 60, 80, 100, 120, 160, 200, 250, 300].map((b, i) => { const y = yDe(b), w = 36 + (y - 30) * 46 / 222, s = i % 2 ? 1 : -1; return `<path d="M${160 + s * (w - 8)} ${y}H${160 + s * 10}" stroke="var(--ink)" stroke-width="1.5" opacity=".4"/><text x="${160 + s * (w - 14)}" y="${y - 3}" text-anchor="${s > 0 ? 'end' : 'start'}">${b}</text>`; }).join('');
      $('visuel').innerHTML = `<svg viewBox="0 0 320 336"><path d="M112 8h96l74 316H38z" fill="var(--main)"/><path d="M208 8l74 316h-26L188 8z" fill="var(--deep)"/><path d="M124 28h72l46 224H78z" fill="var(--card)"/><g fill="var(--ink)" font-size="12" font-weight="700">${ech}</g><path d="M52 266h216l14 58H38z" fill="var(--deep)"/><rect x="38" y="320" width="244" height="10" rx="3" fill="var(--main)"/><g id="bras" style="transform-origin:160px 292px"><path d="M160 292V24" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><g id="poids"><path d="M134-16h52l-9 32h-34z" fill="var(--hot)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/></g></g><circle cx="160" cy="292" r="9" fill="var(--hot)" stroke="var(--ink)" stroke-width="3"/></svg>`;
    }
    this.tempo();
  },
  tempo(b = M.bpm) { $('poids')?.setAttribute('transform', `translate(0 ${yDe(b)})`); },
  repos() { for (const id of ['bras', 'aig', 'coeur', 'bille']) if ($(id)) $(id).style.transform = ''; if ($('num')) $('num').textContent = '1'; },
  bouge(e, p) {
    const x = (e.n % 2 ? -1 : 1) * Math.sin(Math.PI * p);
    if ($('num')) { $('num').textContent = e.i + 1; $('num').style.opacity = e.tait ? .35 : 1; $('aig').style.transform = `rotate(${(e.i + p) / M.beats * 360}deg)`; if (!calme.matches) $('coeur').style.transform = `scale(${1 + (e.tait ? 0 : .13) * (1 - Math.min(1, p * 3))})`; }
    else if (calme.matches) return;
    else if ($('bille')) $('bille').style.transform = `translateX(${x * 118}px)`;
    else if ($('bras')) $('bras').style.transform = `rotate(${x * 20}deg)`;
  }
};
function dessineBeats() { allumé = -1; $('beats').innerHTML = M.acc.map((a, i) => `<button class="a${a}" data-beat="${i}" aria-label="Temps ${i + 1}, ${['muet', 'normal', 'accentué'][a]}"></button>`).join(''); }
function dessineJeu() {
  $('play').textContent = on ? 'Arrêter' : 'Lancer'; if ($('k-play')) $('k-play').textContent = $('play').textContent; if ($('l-play')) { $('l-play').innerHTML = ico(on ? 'pause' : 'lire'); $('l-play').ariaLabel = on ? 'Arrêter le métronome' : 'Lancer le métronome'; } if (!on) { colonne = -1; for (const x of document.querySelectorAll('.strum .la')) x.classList.remove('la'); }
  const t = M.ramp.on && M.muet.on ? '2 actifs' : M.ramp.on ? 'Vers ' + M.ramp.but : M.muet.on ? 'Muets' : 'Aucun';
  const o = [['sig', 'Mesure', M.beats + ' temps'], ['sub', 'Subdiv.', SUBS[M.sub][0]], ['son', 'Son', SONS[M.son]], ['train', 'Entraîn.', t], ['timer', 'Timer', R ? 'En cours' : mmss(T.sec)]].filter(x => C.outils[x[0]]);
  $('outils').innerHTML = o.map(x => `<button data-act="outil:${x[0]}" class="${x[0] === 'train' && (M.ramp.on || M.muet.on) || x[0] === 'timer' && R ? 'actif' : ''}">${x[1]}<b>${x[2]}</b></button>`).join(''); $('outils').hidden = !o.length;
  const c = vueT(D.songs[M.song]); $('chanson').textContent = c && !c.del ? c.name + (c.but ? ` · visé ${c.but}` : '') : 'Musique ou exercice';
}

/* ---------- timer ---------- */
const T = Object.assign({ sec: 60, metro: false, prep: true, compte: true, alarme: 'cloche', nom: '', a: null, b: null }, LS.get('timer', {}));
const gardeT = () => LS.set('timer', T);
const ALARMES = { cloche: 'Cloche', bip: 'Bip', douce: 'Douce' };
let R = null, sonnerie = null;
const paire = () => T.compte && T.a !== T.b && accord(T.a) && accord(T.b) ? [T.a, T.b] : null;
const Minuteur = {
  bip(f, d, v) { if (ctx?.state === 'running') note(ctx.currentTime + .01, 'sine', f, f, d, v, ctx.destination); },
  sonner() {
    this.taire(); if (ctx?.state !== 'running') return; const g = sonnerie = ctx.createGain(); g.gain.value = .85; g.connect(ctx.destination); const t = ctx.currentTime + .02;
    if (T.alarme === 'bip') for (let i = 0; i < 9; i++) note(t + Math.floor(i / 3) * .9 + i % 3 * .17, 'square', 1760, 1760, .11, .45, g);
    else if (T.alarme === 'douce') [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(t + i * .32, 'sine', f, f, .9, .5, g));
    else for (let i = 0; i < 3; i++) [[880, .6, 1.3], [1760, .3, .9], [2637, .18, .5]].forEach(([f, a, d]) => note(t + i * .85, 'sine', f, f, d, a, g));
  },
  taire() { sonnerie?.disconnect(); sonnerie = null; },
  async lancer() {
    this.taire(); ferme = null; fermer(); clearInterval(this.h); $('toast').hidden = true;
    await reveiller(); if (C.auto) seanceGo(); if (S && T.compte) { S.chg = true; gardeS(); }
    R = { phase: T.prep ? 'prep' : 'run', total: T.sec * 1000, fin: Date.now() + (T.prep ? 3000 : T.sec * 1000), vu: -1 };
    if (onglet !== 'jouer') aller_('jouer'); Vis.creer(); dessineJeu(); eveil(); this.h = setInterval(() => this.tic(), 80); if (!T.prep) this.depart(); this.tic();
  },
  depart() { this.bip(1320, .25, .7); if (T.metro && !on) { R.metro = true; lancer(); } },
  tic() {
    if (!R || R.phase === 'pause') return; let reste = R.fin - Date.now();
    if (R.phase === 'prep' && reste <= 0) { R.phase = 'run'; R.fin += R.total; R.vu = -1; reste = R.fin - Date.now(); this.depart(); }
    if (R.phase === 'run' && reste <= 0) return this.termine();
    const n = Math.ceil(reste / 1000); if (n !== R.vu) { R.vu = n; if (n <= 3) this.bip(R.phase === 'prep' ? 660 : 990, .1, .5); if ($('t-num')) { $('t-num').textContent = R.phase === 'prep' ? n : mmss(n); $('t-txt').textContent = R.phase === 'prep' ? 'Prépare-toi' : paire() ? '' : 'Touche pour mettre en pause'; } }
    if ($('t-arc')) $('t-arc').style.strokeDasharray = `${R.phase === 'prep' ? 100 : reste / R.total * 100} 200`;
  },
  pause() { if (!R) return; if (R.phase === 'pause') { R.phase = R.avant; R.fin = Date.now() + R.reste; R.vu = -1; if (R.metro && !on) lancer(); this.tic(); } else { R.avant = R.phase; R.reste = R.fin - Date.now(); R.phase = 'pause'; if (R.metro && on) arreter(); $('t-txt').textContent = 'Touche pour reprendre'; } eveil(); },
  arreter() { clearInterval(this.h); const m = R?.metro; R = null; if (m && on) arreter(); Vis.creer(); dessineJeu(); eveil(); },
  termine() { const sec = R.total / 1000; this.arreter(); this.sonner(); if (!$('sheet').hidden) return toast('Temps écoulé', 'Noter', () => Feuilles.resultat(sec)); Feuilles.resultat(sec); },
  dessine() { const pa = paire(), v = $('visuel'); v.innerHTML = `<div id="t-zone" class="${pa ? v.clientHeight > 270 ? 'avec' : 'avec cote' : ''}">${pa ? `<div>${`<b>${esc(nomEn(accord(pa[0])))}</b>`}${schema(accord(pa[0]))}</div>` : ''}<svg viewBox="0 0 320 320" id="t-rond" role="button" aria-label="Timer, toucher pour mettre en pause"><circle cx="160" cy="160" r="142" fill="none" stroke="var(--line)" stroke-width="18"/><circle id="t-arc" cx="160" cy="160" r="142" fill="none" stroke="var(--hot)" stroke-width="18" stroke-linecap="round" pathLength="100" stroke-dasharray="100 200" transform="rotate(-90 160 160)"/><text id="t-num" x="160" y="182" text-anchor="middle" font-size="92" font-weight="800" fill="var(--ink)" style="font-variant-numeric:tabular-nums">${mmss(R.total / 1000)}</text><text id="t-txt" x="160" y="222" text-anchor="middle" font-size="16" fill="var(--ink)"></text></svg>${pa ? `<div><b>${esc(nomEn(accord(pa[1])))}</b>${schema(accord(pa[1]))}</div>` : ''}</div><button id="t-stop" class="ic" aria-label="Arrêter le timer">${ico('x')}</button>`; R.vu = -1; if (R.phase === 'pause') { $('t-num').textContent = mmss(Math.ceil(R.reste / 1000)); $('t-txt').textContent = 'Touche pour reprendre'; $('t-arc').style.strokeDasharray = `${R.reste / R.total * 100} 200`; } }
};

/* ---------- séance en cours ---------- */
let S = LS.get('seance', null), info = '';
if (S?.since && Date.now() - S.seen > 120000) { S.acc += Math.max(0, S.seen - S.since); S.since = null; info = 'En pause depuis la fermeture'; }
const ecoule = () => S ? S.acc + (S.since ? Date.now() - S.since : 0) : 0;
const gardeS = () => { if (S) { S.seen = Date.now(); LS.set('seance', S); } else LS.del('seance'); };
function seanceGo() { const n = Date.now(); info = ''; if (!S) S = { id: uid('s'), at: n, acc: 0, since: n, lo: 0, hi: 0 }; else if (!S.since) S.since = n; gardeS(); dessineS(); eveil(); }
function seancePause() { if (S?.since) { S.acc += Date.now() - S.since; S.since = null; } gardeS(); dessineS(); eveil(); }
function noteTempo() { if (S && on) { S.lo = S.lo ? Math.min(S.lo, M.bpm) : M.bpm; S.hi = Math.max(S.hi || 0, M.bpm); } }
let etatS = '';
function dessineS() {
  const s = Math.floor(ecoule() / 1000), h = Math.floor(s / 3600), min = stats().jour + Math.floor(s / 60);
  $('s-time').textContent = S ? (h ? h + ':' : '') + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60) : 'Prêt à jouer';
  $('s-sub').textContent = S ? info || (S.since ? 'Séance en cours' : 'En pause') : min >= C.but ? 'Objectif du jour atteint' : `Encore ${duree(C.but - min)} aujourd’hui`;
  $('arc').style.strokeDasharray = `${Math.min(100, min / C.but * 100)} 100`; $('arc').style.opacity = min ? 1 : 0; $('arc-t').textContent = min;
  if (Lecteur.id) { $('l-chrono').lastElementChild.textContent = S ? $('s-time').textContent : 'Chrono'; $('l-chrono').classList.toggle('va', !!S?.since); }
  const e = S ? S.since ? 'pause' : 'lire' : 'chrono'; if (e !== etatS) { etatS = e; $('s-main').innerHTML = ico(e); $('s-main').ariaLabel = { pause: 'Mettre en pause', lire: 'Reprendre', chrono: 'Démarrer le chronomètre sans métronome' }[e]; $('s-end').hidden = !S; }
}
let sec = 0; setInterval(() => { if (S?.since && !document.hidden) { dessineS(); if (++sec % 5 === 0) gardeS(); } }, 1000);

/* ---------- synchronisation GitHub ---------- */
const Sync = {
  etat: '', cours: null, minuteur: 0,
  conf: () => LS.get('sync', null),
  b64: s => { const o = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < o.length; i += 8192) r += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(r); },
  txt: b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0))),
  async api(url, opt = {}) {
    const c = this.conf(), stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    try { return await fetch(url, { cache: 'no-store', ...opt, signal: stop.signal, headers: { Authorization: 'Bearer ' + c.cle, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }); } finally { clearTimeout(t); }
  },
  url() { return `https://api.github.com/repos/${this.conf().depot.split('/').map(encodeURIComponent).join('/')}/contents/pratique.json`; },
  bientot(ms = 1500) { if (!this.conf()) return; clearTimeout(this.minuteur); this.minuteur = setTimeout(() => this.lancer(), ms); },
  lancer() { return this.cours ||= this.faire().finally(() => { this.cours = null; if (LS.get('sale', false) && this.etat === 'ok') this.bientot(4000); if (onglet === 'reglages') Vues.reglages(); }); },
  async images() { // chaque image est un fichier à part, envoyé ou reçu une seule fois
    const faits = new Set(LS.get('images', [])); let recu = false;
    const pages = new Set(chansons().flatMap(tabDe));
    for (const id of Img.utiles()) try {
      const page = pages.has(id), url = this.url().replace('pratique.json', page ? `tablatures/${id}.jpg` : `images/${id}.txt`), ici = await Img.lire(id), tete = 'data:image/jpeg;base64,';
      if (!ici) {
        const r = await this.api(url); if (!r.ok) continue; const d = await r.json(); let b = d.content; if (!b && d.git_url) b = (await (await this.api(d.git_url)).json()).content;
        const v = page ? tete + String(b || '').replace(/\s/g, '') : this.txt(b || ''); if (/^data:image\/jpeg;base64,[\w+/]+=*$/.test(v)) { await Img.ecrire(id, v); faits.add(id); recu = true; if (Lecteur.id) Lecteur.pages(); }
      } else if (!faits.has(id)) { const w = await this.api(url, { method: 'PUT', body: JSON.stringify({ message: page ? 'Ajout d’une page de tablature' : 'Ajout d’une pochette', content: page ? ici.slice(tete.length) : this.b64(ici) }) }); if (w.ok || w.status === 422) faits.add(id); }
    } catch {}
    LS.set('images', [...faits]); if (recu && $('sheet').hidden) Vues[onglet]();
  },
  async faire(essai = 0) {
    if (!this.conf()) return; if (navigator.onLine === false) { this.etat = 'Hors ligne, envoi dès le retour du réseau'; return; }
    try {
      const r = await this.api(this.url()); let sha, loin = null;
      if (r.status === 200) { const j = await r.json(); sha = j.sha; let b = j.content; if (!b && j.size) { const g = await this.api(j.git_url); if (!g.ok) throw g; b = (await g.json()).content; } if (b) loin = JSON.parse(this.txt(b)); }
      else if (r.status === 404) { const d = await this.api(this.url().split('/contents/')[0]); if (!d.ok) throw d; } else throw r;
      const recu = loin ? fusion(loin) : false;
      const envoi = !loin || differe(loin);
      if (envoi) {
        LS.set('sale', false);
        const w = await this.api(this.url(), { method: 'PUT', body: JSON.stringify({ message: 'Mise à jour de la pratique', content: this.b64(JSON.stringify({ v: 1, sessions: D.sessions, songs: D.songs, defis: D.defis, accords: D.accords, cfg: D.cfg })), sha }) });
        if ((w.status === 409 || w.status === 422) && essai < 3) { LS.set('sale', true); await new Promise(s => setTimeout(s, 700)); return this.faire(essai + 1); }
        if (!w.ok) { LS.set('sale', true); throw w; }
      } else LS.set('sale', false);
      this.etat = 'ok'; LS.set('sync.quand', Date.now()); if (recu) tout(); await this.images();
    } catch (e) {
      LS.set('sale', true);
      this.etat = e?.status === 401 ? 'Clé refusée ou expirée' : e?.status === 403 ? 'La clé n’a pas le droit d’écrire, ou GitHub limite les demandes' : e?.status === 404 ? 'Dépôt introuvable avec cette clé' : 'GitHub ne répond pas, nouvel essai plus tard';
    }
  }
};
function fusion(L) { // la version la plus récente de chaque élément gagne
  let n = false; if (!L || typeof L !== 'object') return n;
  for (const t of TYPES) for (const [id, o] of Object.entries(L[t] || {})) if (o && typeof o === 'object' && o.id === id && /^[\w-]+$/.test(id) && (!D[t][id] || (+o.u || 0) > (+D[t][id].u || 0))) { D[t][id] = o; n = true; }
  for (const o of Object.values(D.sessions)) for (const k of ['min', 'tempo', 'lo', 'hi', 'feel', 'at', 'u']) if (k in o) o[k] = +o[k] || 0;
  for (const o of Object.values(D.songs)) for (const k of ['best', 'but', 'depart', 'beats', 'cree', 'u']) if (k in o) o[k] = +o[k] || 0;
  const ent = (v, a, z, d) => Array.from({ length: 6 }, (_, i) => { const x = Math.round(+v?.[i]); return x >= a && x <= z ? x : d; });
  for (const o of Object.values(D.accords)) if (!o.del) { o.c = ent(o.c, -1, 24, -1); o.d = ent(o.d, 0, 4, 0); o.opt = Array.isArray(o.opt) ? o.opt.map(Number) : []; }
  for (const o of Object.values(D.songs)) if (o.lignes) o.lignes = Array.isArray(o.lignes) ? o.lignes.filter(l => l && /^[\w-]+$/.test(l.a)).map(l => ({ a: l.a, p: String(l.p || '').replace(/[^DU.]/g, '.').slice(0, 16) })) : [];
  for (const o of Object.values(D.songs)) if (o.tab) o.tab = Array.isArray(o.tab) ? o.tab.filter(x => /^f[a-z0-9]+$/.test(x)) : [];
  for (const o of Object.values(D.defis)) if (o.paire && !(Array.isArray(o.paire) && o.paire.length === 2 && o.paire.every(x => /^[\w-]+$/.test(x)))) delete o.paire;
  for (const o of Object.values(D.defis)) if (!o.del) { for (const k of ['n', 'sec', 'at', 'u']) o[k] = +o[k] || 0; if (!/^\d{4}-\d\d-\d\d$/.test(o.day)) o.day = jTxt(auj()); }
  if (L.cfg && (+L.cfg.u || 0) > (C.u || 0)) { Object.assign(C, L.cfg, { outils: { ...C.outils, ...L.cfg.outils } }); C.but = clamp(+C.but || 20, 5, 240); C.repos = clamp(+C.repos || 0, 0, 4); n = true; }
  if (n) sauver(false); return n;
}
const differe = L => TYPES.some(t => Object.entries(D[t]).some(([id, o]) => (+o.u || 0) > (+L[t]?.[id]?.u || 0))) || (C.u || 0) > (+L.cfg?.u || 0);

/* ---------- feuille du bas ---------- */
let ferme = null;
let nF = 0;
function feuille(html, fin) { nF++; for (const a of $('sheet').getAnimations()) if (!(a instanceof CSSAnimation)) a.cancel(); $('corps').innerHTML = html; ferme = fin || null; $('voile').hidden = $('sheet').hidden = false; $('sheet').style.transform = ''; Img.poser($('corps')); $('corps').scrollTop = 0; $('sheet').focus({ preventScroll: true }); }
function fermer() { if ($('sheet').hidden) return; document.activeElement?.blur(); const f = ferme, no = nF; ferme = null; const fin = () => { if (no !== nF) return f?.(); $('voile').hidden = $('sheet').hidden = true; $('sheet').style.transform = ''; f?.(); }; if (calme.matches) return fin(); const h = $('sheet').style.transform; $('sheet').animate([{ transform: h || 'none' }, { transform: 'translateY(100%)' }], { duration: 180, easing: 'ease-in' }).onfinish = fin; }
$('voile').onclick = fermer;
{ let y = null, t0 = 0; const p = $('poignee'), s = $('sheet');
  p.onpointerdown = e => { y = e.clientY; t0 = e.timeStamp; p.setPointerCapture(e.pointerId); s.style.animation = 'none'; };
  p.onpointermove = e => { if (y !== null) s.style.transform = `translateY(${Math.max(0, e.clientY - y)}px)`; };
  p.onpointerup = p.onpointercancel = e => { if (y === null) return; const d = e.clientY - y; y = null; if (d > 110 || (d > 25 && d / (e.timeStamp - t0) > .5)) fermer(); else s.style.transform = ''; setTimeout(() => { s.style.animation = ''; if ($('sheet').hidden === false) s.style.animation = 'none'; }, 250); };
  new MutationObserver(() => { if (s.hidden) s.style.animation = ''; }).observe(s, { attributes: true, attributeFilter: ['hidden'] }); }
const vv = window.visualViewport;
const clavier = () => { const k = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0; document.documentElement.style.setProperty('--kb', (k > 80 ? k : 0) + 'px'); };
vv?.addEventListener('resize', clavier); vv?.addEventListener('scroll', clavier);
document.addEventListener('focusout', () => setTimeout(() => { if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) scrollTo(0, 0); }, 60));
let tt; function toast(t, nom, f) { const b = $('toast'); b.firstElementChild.textContent = t; const x = b.lastElementChild; x.hidden = !nom; x.textContent = nom || ''; x.onclick = () => { b.hidden = true; f(); }; b.hidden = false; b.style.pointerEvents = nom ? 'auto' : 'none'; clearTimeout(tt); tt = setTimeout(() => { b.hidden = true; }, nom ? 9000 : 2800); }

const pas = (k, v, u = '') => `<span class="pas"><button data-pm="${k}:-1" aria-label="Moins">−</button><b id="pv-${k.replace('.', '-')}">${v}${u}</b><button data-pm="${k}:1" aria-label="Plus">+</button></span>`;
const inter = (k, v, nom, sous) => `<label><span class="grow">${nom}${sous ? `<small>${sous}</small>` : ''}</span><input type="checkbox" class="sw" data-sw="${k}" ${v ? 'checked' : ''}></label>`;
const choix = (act, L, v) => `<div class="choix">${L.map(([k, n]) => `<button data-act="${act}:${k}" aria-pressed="${String(k) === String(v)}">${n}</button>`).join('')}</div>`;

const Feuilles = {
  sig() { feuille(`<h2>Temps par mesure</h2>${choix('sig', [2, 3, 4, 5, 6, 7, 8, 9, 12].map(n => [n, n]), M.beats)}<p class="dim">Touche les cases de l’écran principal pour rendre chaque temps accentué, normal ou muet.</p>${inter('m.decompte', M.decompte, 'Décompte', 'Une mesure avant de commencer').replace('<label>', '<label class="row carte" style="display:flex;margin:0">')}`); },
  sub() { feuille(`<h2>Subdivision</h2>${choix('sub', Object.entries(SUBS).map(([k, v]) => [k, v[0]]), M.sub)}`); },
  son() { feuille(`<h2>Son</h2>${choix('son', Object.entries(SONS), M.son)}<label class="f">Volume<input id="vol" type="range" min="5" max="100" value="${M.vol}"></label>`); $('vol').oninput = e => { M.vol = +e.target.value; if (bus) bus.gain.value = gain(); gardeM(); }; },
  train() {
    const r = M.ramp, m = M.muet;
    feuille(`<h2>Entraînement</h2><div class="grp">${inter('m.ramp.on', r.on, 'Tempo progressif', 'Le tempo monte par paliers')}
      ${r.on ? `<div><span class="grow">Tempo visé</span>${pas('ramp.but', r.but)}</div><div><span class="grow">Palier</span>${pas('ramp.pas', r.pas, ' BPM')}</div><div><span class="grow">Toutes les</span>${pas('ramp.mes', r.mes, ' mes.')}</div><div><span class="grow">Repartir au début une fois arrivé</span><input type="checkbox" class="sw" data-sw="m.ramp.fin" aria-label="Repartir au début" ${r.fin === 'boucle' ? 'checked' : ''}></div>` : ''}</div>
      <div class="grp">${inter('m.muet.on', m.on, 'Temps muets', 'Le clic se tait, à toi de tenir')}${m.on ? `<div>${choix('muet', [['mesures', 'Mesures entières'], ['hasard', 'Au hasard']], m.mode)}</div>${m.mode === 'mesures' ? `<div><span class="grow">Avec le clic</span>${pas('muet.joue', m.joue, ' mes.')}</div><div><span class="grow">Sans le clic</span>${pas('muet.tait', m.tait, ' mes.')}</div>` : `<div><span class="grow">Temps coupés</span>${pas('muet.pct', m.pct, ' %')}</div>`}` : ''}</div>`);
  },
  saisie() { let v = ''; feuille(`<div id="saisi">${M.bpm}</div><div class="pave">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, 'OK'].map(k => `<button data-k="${k}" class="${k === 'OK' ? 'main' : ''}">${k}</button>`).join('')}</div>`);
    $('corps').querySelector('.pave').onclick = e => { const k = e.target.dataset.k; if (!k) return; if (k === 'OK') { if (+v) tempo(+v); return fermer(); } v = k === '⌫' ? v.slice(0, -1) : (v + k).slice(0, 3); if (+v > MAX) v = String(MAX); $('saisi').textContent = v || M.bpm; }; },
  choisir() {
    const c = o => { const c = vueT(o); return `<button class="carte" data-act="charger:${c.id}"><b>${esc(c.name)}</b>${c.id === M.song ? ' · en cours' : ''}<br><small>${sansT(o) ? 'Sans tempo' : c.best ? c.best + ' BPM' : 'Pas encore de tempo'}${c.but ? ` sur ${c.but}` : ''}</small></button>`; }, L = triChansons(), g = (k, n) => { const x = L.filter(c => genre(c) === k); return x.length ? `<p class="titre pt ${k}">${n}</p>${x.map(c).join('')}` : ''; };
    feuille(`<h2>Sur quoi tu travailles ?</h2>${accordsDe(D.songs[M.song] || {}).length ? `<button class="wide main" data-act="chanson:${M.song}">Ouvrir la fiche en cours</button>` : ''}<div>${g('musique', 'Musiques')}${g('exo', 'Exercices')}</div><div class="duo"><button class="main" data-act="nouveau:musique">Nouvelle musique</button><button class="main" data-act="nouveau:exo">Nouvel exercice</button></div>${M.song ? '<button class="txt" data-act="charger:">Jouer librement</button>' : ''}`);
  },
  editer(c, k = 'musique') {
    const n = !c; c = c || { name: '', but: '', best: '', note: '', kind: k }; let pdc = c.pochette || '', jeu = jeuDe(c), capo = capoDe(c), g = genre(c), etat = n ? 'cours' : etatDe(c), cat = catDe(c);
    const bt = (L, v) => Object.entries(L).map(([a, b]) => `<button data-v="${a}" aria-pressed="${a === v}">${b}</button>`).join(''), pose = (id, f) => { $(id).onclick = e => { const v = e.target.dataset.v; if (!v) return; f(v); for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); maj(); }; };
    feuille(`<h2 id="e-t"></h2><div class="seg" id="e-g" style="margin:0">${bt({ musique: 'Musique', exo: 'Exercice' }, g)}</div><label class="f">Nom<input id="e-nom" maxlength="80" autocomplete="off" enterkeyhint="done" value="${esc(c.name)}"></label><div class="row" id="e-po"><label class="row grow" style="cursor:pointer"><span id="e-ap">${pochette(c, 64)}</span><b>Choisir la pochette</b><input id="e-img" type="file" accept="image/*" hidden></label><button class="txt" id="e-sup">Retirer</button></div><label class="f" id="e-la">Artiste<input id="e-art" maxlength="60" autocomplete="off" placeholder="Facultatif" value="${esc(c.artiste)}"></label><label class="f" id="e-lv">Vidéo YouTube<input id="e-vid" type="url" inputmode="url" maxlength="300" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Colle le lien ici" value="${esc(videoYT(c.video))}"></label><div class="choix" id="e-jeu">${bt(JEUX, jeu)}</div><div class="row carte" id="e-cp" style="display:flex;margin:0"><span class="grow">Capo</span><span class="pas"><button id="e-c-" aria-label="Capo plus bas">−</button><b id="e-cv" aria-live="polite"></b><button id="e-c+" aria-label="Capo plus haut">+</button></span></div><div class="choix" id="e-etat">${bt({ envie: 'À apprendre', cours: 'En cours', su: 'Maîtrisée' }, etat)}</div><div class="choix" id="e-cat">${bt({ ...CATS, autre: 'Autre' }, cat)}</div><label class="row carte" id="e-sl" style="display:flex;margin:0"><span class="grow">Travailler avec un tempo</span><input type="checkbox" class="sw" id="e-st" ${sansT(c) ? '' : 'checked'}></label><div class="duo" id="e-td"><label class="f">Tempo actuel<input id="e-best" inputmode="numeric" maxlength="3" placeholder="${M.bpm}" value="${esc(c.best || '')}"></label><label class="f">Tempo visé<input id="e-but" inputmode="numeric" maxlength="3" placeholder="120" value="${esc(c.but || '')}"></label></div><label class="f">Note<textarea id="e-note" rows="2" maxlength="500" placeholder="Doigté, passage difficile…">${esc(c.note)}</textarea></label><p id="e-err" role="alert" hidden></p><button class="wide main" id="e-ok">${n ? 'Ajouter' : 'Enregistrer'}</button>`);
    const maj = () => { const x = g === 'exo'; $('e-t').textContent = !n ? 'Modifier' : x ? 'Nouvel exercice' : 'Nouvelle musique'; $('e-la').hidden = $('e-lv').hidden = $('e-cp').hidden = $('e-etat').hidden = $('e-po').hidden = $('e-jeu').hidden = x; $('e-sup').hidden = !pdc; $('e-cat').hidden = $('e-sl').hidden = !x; $('e-td').hidden = x && !$('e-st').checked; }; const cap = d => { capo = clamp(capo + d, 0, 12); $('e-cv').textContent = capo ? 'Case ' + capo : 'Sans'; $('e-c-').disabled = !capo; $('e-c+').disabled = capo === 12; }; $('e-c-').onclick = () => cap(-1); $('e-c+').onclick = () => cap(1); cap(0); $('e-st').onchange = () => maj(); pose('e-g', v => { g = v; }); pose('e-etat', v => { etat = v; }); pose('e-jeu', v => { jeu = v; });
    const apercu = () => { $('e-ap').innerHTML = pochette({ pochette: pdc }, 64); Img.poser($('e-ap')); maj(); }; $('e-sup').onclick = () => { pdc = ''; apercu(); };
    $('e-img').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const id = 'f' + uid(''); await Img.ecrire(id, await Img.reduire(f)); pdc = id; if ($('e-ap')) apercu(); } catch { $('e-err').textContent = 'Cette image n’a pas pu être lue.'; $('e-err').hidden = false; } }; pose('e-cat', v => { cat = v; }); maj();
    $('e-ok').onclick = () => { const name = $('e-nom').value.trim(), lu = id => { const v = $(id).value.trim(); return v ? +v : 0; }, vid = $('e-vid').value.trim(), video = videoYT(vid), best = lu('e-best'), but = lu('e-but'), bad = x => x && !(x >= MIN && x <= MAX);
      const m = !name ? 'Donne-lui un nom.' : bad(best) || bad(but) || Number.isNaN(best + but) ? `Un tempo va de ${MIN} à ${MAX}.` : g === 'musique' && vid && !video ? 'Ce lien ne mène pas à une vidéo YouTube.' : ''; if (m) { $('e-err').textContent = m; $('e-err').hidden = false; return; }
      const o = { beats: M.beats, acc: [...M.acc], sub: M.sub, cree: Date.now(), ...c, id: c.id || uid('m'), name, but, best, depart: c.depart || best, kind: g, etat, cat, st: g === 'exo' && !$('e-st').checked, jeu, pochette: pdc, video, capo, artiste: $('e-art').value.trim(), note: $('e-note').value.trim() }; mettre('songs', o); sousRep = g; LS.set('rep', g); tout(); if (n) { if (g === 'exo' || etat !== 'envie') charger(o.id, false); fermer(); onglet === 'jouer' || toast(`${name} ajouté.`); } else Feuilles.chanson(o.id); if (n && g === 'musique' && jeu !== 'solo') Feuilles.chanson(o.id); };
  },
  timer() {
    const L = [30, 60, 120, 300];
    const pa = paire(), gp = pa && defis().find(g => g.cle === [...pa].sort().join('|')), cs = (k, n) => `<button data-act="slot:${k}" class="acc">${accord(T[k]) ? `<b>${esc(nomEn(accord(T[k])))}</b>${schema(accord(T[k]))}` : `<b>${n}</b>${ico('plus')}`}</button>`;
    feuille(`<h2>Timer</h2>${T.compte ? `<div class="slots">${cs('a', 'Accord 1')}<span>↔</span>${cs('b', 'Accord 2')}</div>${gp ? `<p class="dim" style="text-align:center">Record : ${gp.best} par minute</p>` : ''}` : ''}${choix('duree', L.map(s => [s, s < 60 ? s + ' s' : s / 60 + ' min']), T.sec)}<div class="grp"><div><span class="grow">Durée</span>${pas('timer.sec', mmss(T.sec))}</div>${inter('t.compte', T.compte, 'Compter mes changements', 'Tu notes ton score après l’alarme')}${inter('t.metro', T.metro, 'Avec le métronome')}${inter('t.prep', T.prep, '3 secondes pour me placer')}<div><span class="grow">Alarme${choix('alarme', Object.entries(ALARMES), T.alarme).replace('class="choix"', 'class="choix" style="margin-top:6px"')}</span></div></div>${R ? '<button class="wide" data-act="timerstop">Arrêter le timer en cours</button>' : ''}<button class="wide main" data-act="timergo">${R ? 'Recommencer' : 'Démarrer'}</button>`);
  },
  resultat(sec) {
    if (!T.compte) return feuille(`<div class="fete"><h2>Temps écoulé</h2><strong>${mmss(sec)}</strong></div><button class="wide main" data-act="timergo">Recommencer</button><button class="txt" data-act="fermer">Fermer</button>`, () => Minuteur.taire());
    const pa = paire(); if (pa) T.nom = pa.map(i => nomEn(accord(i))).join(' ↔ '); const L = defis(), cle = pa && [...pa].sort().join('|'), noms = L.slice(0, 5).map(g => g.nom), prec = v => pa ? L.find(g => g.cle === cle) : L.find(g => !g.paire && g.nom.toLowerCase() === v.trim().toLowerCase());
    feuille(`<h2>Temps écoulé</h2><p>Combien de changements en ${mmss(sec)} ?</p><div class="compteur"><button data-q="-1" aria-label="Moins">−</button><input id="q-n" inputmode="numeric" maxlength="3" placeholder="0" aria-label="Nombre de changements"><button data-q="1" aria-label="Plus">+</button></div>${pa ? `<p style="text-align:center"><b>${esc(T.nom)}</b></p>` : ''}<label class="f" ${pa ? 'hidden' : ''}>Accords<input id="q-nom" maxlength="40" autocomplete="off" placeholder="Sol, Do" value="${esc(T.nom)}"></label>${noms.length && !pa ? `<div class="choix" id="q-ch">${noms.map(n => `<button>${esc(n)}</button>`).join('')}</div>` : ''}<p class="dim" id="q-rec"></p><p id="q-err" role="alert" hidden></p><button class="wide main" id="q-re">Enregistrer et recommencer</button><div class="duo"><button id="q-ok">Enregistrer</button><button data-act="timergo">Refaire sans noter</button></div>`, () => Minuteur.taire());
    const rec = () => { const g = prec($('q-nom').value); $('q-rec').textContent = g ? `Dernier score : ${g.pts.at(-1)[1]} par minute. Record : ${g.best}.` : ''; $('q-rec').hidden = !g; }; rec(); $('q-nom').oninput = rec;
    $('corps').querySelector('.compteur').onclick = e => { const q = +e.target.dataset.q; if (!q) return; Minuteur.taire(); const v = $('q-n').value === '' ? (prec($('q-nom').value)?.dernier.n || 20) - (q > 0 ? 1 : -1) : +$('q-n').value || 0; $('q-n').value = clamp(v + q, 0, 999); };
    if ($('q-ch')) $('q-ch').onclick = e => { if (e.target.tagName === 'BUTTON') { $('q-nom').value = e.target.textContent; rec(); } };
    const note = () => { const n = Math.round(+$('q-n').value); if (!(n >= 1 && n <= 999)) { $('q-err').textContent = 'Indique ton nombre de changements.'; $('q-err').hidden = false; return false; } const nom = $('q-nom').value.trim() || 'Accords', g = prec(nom), v = Math.round(n * 60 / sec), b0 = new Set(badges().filter(b => b.ok).map(b => b.id)); T.nom = nom; gardeT(); mettre('defis', { id: uid('d'), at: Date.now(), day: jTxt(auj()), nom: g?.nom || nom, n, sec, ...(pa ? { paire: pa } : {}) }); tout(); const neuf = badges().find(b => b.ok && !b0.has(b.id)); if (g && v > g.best || neuf) { toast(neuf ? `Badge « ${neuf.nom} » obtenu` : `Nouveau record : ${v} par minute`); if (C.feter) confettis(); } else toast(`${v} par minute, c’est noté.`); return true; };
    $('q-ok').onclick = () => { if (note()) fermer(); }; $('q-re').onclick = () => { const t = $('toast'); if (note()) { const m = t.firstElementChild.textContent; Minuteur.lancer().then(() => toast(m)); } };
  },
  defi(id) {
    const g = defis().find(g => g.dernier.id === id); if (!g) return fermer();
    feuille(`<h2 style="overflow-wrap:anywhere">${esc(g.nom)}</h2>${g.paire?.every(accord) ? `<div class="accs">${g.paire.map(i => vignette(accord(i), 'voir')).join('')}</div>` : ''}<div class="deux"><div><b>${g.best}</b>record par minute</div><div><b>${g.pts.length}</b>${g.pts.length > 1 ? 'essais' : 'essai'}</div></div>${courbe(g.pts, 0, 'Changements par minute', '')}<button class="wide main" data-act="defigo:${esc(id)}">Nouvel essai</button><button class="txt" data-act="defidel:${esc(id)}">Supprimer le dernier essai (${+g.dernier.n})</button>`);
  },
  chanson(id) {
    const c = vueT(D.songs[id]), s = stats().parChanson[id]; if (!c || c.del) return fermer(); const pc = c.but && c.best ? Math.min(100, c.best / c.but * 100) : 0, mus = genre(c) === 'musique', L = (c.lignes || []).filter(l => accord(l.a)), A = accordsDe(c), acc = mus && jeuDe(c) !== 'solo', solo = mus && jeuDe(c) !== 'acc', tab = tabDe(c);
    feuille(`<div class="row" style="gap:14px">${mus ? pochette(c, 84) : ''}<div class="grow"><h2 style="overflow-wrap:anywhere">${esc(c.name)}</h2><p class="dim">${mus ? (c.artiste ? esc(c.artiste) + '<br>' : '') + (jeuDe(c) === 'deux' ? 'Accompagnement et solo' : JEUX[jeuDe(c)]) + ' · ' + { cours: 'En cours', envie: 'À apprendre', su: 'Maîtrisée' }[etatDe(c)] + (capoDe(c) ? `<br><b class="capo">Capo case ${capoDe(c)}</b>` : '') : 'Exercice · ' + CATS[catDe(c)].replace('Autres', 'Autre')}</p></div></div>
      ${mus ? videoYT(c.video) ? `<a class="wide lien" href="${esc(videoYT(c.video))}" target="_blank" rel="noopener">${ico('lire')} Voir la vidéo</a>` : `<button class="wide" data-act="video:${id}">${ico('lire')} Ajouter une vidéo YouTube</button>` : ''}
      ${solo ? tab.length ? `<button class="tabl" data-act="lire:${id}"><span>${tab.slice(0, 3).map(f => `<img data-f="${esc(f)}" alt="" hidden>`).join('')}</span><b>Ouvrir la tablature</b><small>${tab.length} page${tab.length > 1 ? 's' : ''}</small></button>` : `<button class="wide main" data-act="tab+:${id}">${ico('tab')} Ajouter la tablature</button><p class="dim" style="margin-top:-6px">Un PDF, ou des photos. Elle s’ouvrira ici, même hors ligne.</p>` : ''}
      ${acc ? A.length ? `<div class="accs ${A.length === 4 ? 'quatre' : ''}">${A.map(i => vignette(accord(i), 'voir')).join('')}</div>${L.some(l => /[DU]/.test(l.p)) ? `<div class="strums live">${L.map(l => ligneStrum(l)).join('')}</div>` : ''}` : '<p class="dim">Ajoute les accords et le strumming pour les avoir sous les yeux en jouant.</p>' : ''}
      ${acc && A.length ? `<div class="row fiche"><button data-pas="-1" aria-label="Ralentir">−</button><b id="k-bpm">${id === M.song || !c.best ? M.bpm : c.best}</b><button data-pas="1" aria-label="Accélérer">+</button><button class="main grow" data-act="fichejouer:${id}" id="k-play">${on && id === M.song ? 'Arrêter' : 'Lancer'}</button></div>` : solo && (tab.length || acc) ? '' : `<button class="wide ${solo ? '' : 'main'}" data-act="travailler:${id}">Travailler</button>`}
      ${acc ? `<div class="duo"><button data-act="lignes:${id}">${A.length ? 'Modifier les accords' : 'Ajouter les accords'}</button>${A.length > 1 ? `<button data-act="changer:${id}">Travailler un changement</button>` : ''}</div>` : ''}
      ${c.note ? `<p class="carte" style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0">${esc(c.note)}</p>` : ''}${c.but ? `<div><b>${c.best || 0} BPM</b> sur ${c.but}${c.best >= c.but ? ', tempo visé atteint' : ''}<div class="barre"><i style="background:var(--c${mus ? 1 : 2});width:${pc}%"></i></div></div>` : ''}${sansT(D.songs[id]) ? '' : courbe(s?.pts, c.but)}<div class="deux"><div><b>${duree(s?.min || 0)}</b>de travail</div><div><b>${s ? fmt(s.last, { day: 'numeric', month: 'short' }) : 'Jamais'}</b>dernière séance</div></div>${solo && tab.length ? `<div class="duo"><button data-act="tab+:${id}">Remplacer la tablature</button><button data-act="tab-:${id}">Retirer la tablature</button></div>` : ''}${mus ? c.paroles ? `<button class="carte row" style="display:flex;margin:0" data-act="paroles:${id}"><span class="grow">Paroles</span>${ico('av')}</button>` : `<button class="txt" data-act="parolesm:${id}">Ajouter les paroles</button>` : ''}<div class="duo"><button data-act="modifier:${id}">Modifier</button><button data-act="effacer:${id}">Supprimer</button></div>`);
  },
  paroles(id) { // lecture : les titres entre crochets, comme [Refrain], passent en gras
    const c = D.songs[id]; if (!c || c.del || !c.paroles) return Feuilles.chanson(id); const A = accordsDe(c), v = vueT(c);
    feuille(`<div class="row"><button class="rond" data-act="chanson:${id}" aria-label="Retour à la fiche">${ico('ar')}</button><div class="grow"><b style="overflow-wrap:anywhere">${esc(c.name)}</b>${capoDe(c) ? `<small class="dim" style="display:block">Capo case ${capoDe(c)}</small>` : ''}</div><button class="rond" id="p-m" aria-label="Texte plus petit">A−</button><button class="rond" id="p-p" aria-label="Texte plus grand">A+</button></div>${A.length ? `<div class="puces">${A.map(i => `<i>${esc(nomEn(accord(i)))}</i>`).join('')}</div>` : ''}<div class="paroles" id="p-t">${c.paroles.split('\n').map(l => /^\s*\[.+\]\s*$/.test(l) ? `<b>${esc(l.trim().slice(1, -1))}</b>` : `<p>${esc(l) || '&nbsp;'}</p>`).join('')}</div><button class="txt" data-act="parolesm:${id}">Modifier les paroles</button><div class="row fiche colle"><button data-pas="-1" aria-label="Ralentir">−</button><b id="k-bpm">${id === M.song || !v.best ? M.bpm : v.best}</b><button data-pas="1" aria-label="Accélérer">+</button><button class="main grow" data-act="fichejouer:${id}" id="k-play">${on && id === M.song ? 'Arrêter' : 'Lancer'}</button></div>`);
    let t = clamp(+LS.get('paroles.t', 18) || 18, 14, 30); const taille = d => { t = clamp(t + d, 14, 30); $('p-t').style.fontSize = t + 'px'; $('p-m').disabled = t === 14; $('p-p').disabled = t === 30; if (d) LS.set('paroles.t', t); }; $('p-m').onclick = () => taille(-2); $('p-p').onclick = () => taille(2); taille(0);
  },
  parolesm(id) {
    const c = D.songs[id]; if (!c || c.del) return; const avant = c.paroles || '';
    const garde = () => { const t = z.value.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\s+$/g, ''); if (t === avant) return false; mettre('songs', { ...D.songs[id], paroles: t }); return true; };
    feuille(`<h2>Paroles</h2><p class="dim">Colle le texte ici. Un titre entre crochets, comme [Refrain], s’affichera en gras.</p><textarea id="p-z" rows="13" maxlength="12000" autocomplete="off" spellcheck="false" aria-label="Paroles">${esc(avant)}</textarea><button class="wide main" id="p-ok">Enregistrer</button>`, () => { if (garde()) { tout(); toast('Paroles enregistrées.'); } });
    const z = $('p-z'); $('p-ok').onclick = () => { garde(); tout(); D.songs[id].paroles ? Feuilles.paroles(id) : Feuilles.chanson(id); };
  },
  lignes(id, L) { // accords et flèches, une ligne par accord
    const c = D.songs[id]; L = L || (c.lignes || []).filter(l => accord(l.a)).map(l => ({ ...l }));
    const re = () => { const h = $('corps').scrollTop; Feuilles.lignes(id, L); $('corps').scrollTop = h; };
    feuille(`<h2>Accords et strumming</h2>${L.length ? '<p class="dim">Touche une case : ↓, ↑, puis vide. Les cases vont par deux pour chaque temps.</p>' : '<p class="dim">Une ligne par accord, avec ses flèches si tu veux.</p>'}<div class="strums edit" id="l-l">${L.map((l, i) => `<div class="strum"><button data-l="${i}" data-q="acc">${esc(nomEn(accord(l.a)))}</button><div>${[...l.p].map((x, j) => `<button data-l="${i}" data-j="${j}" aria-label="${{ D: 'bas', U: 'haut', '.': 'vide' }[x]}">${FL[x]}</button>`).join('')}</div><p class="row"><button data-l="${i}" data-q="-">−</button><span class="dim">${l.p.length / 2} temps</span><button data-l="${i}" data-q="+">+</button><i class="grow"></i>${i ? `<button data-l="${i}" data-q="haut">Monter</button>` : ''}<button data-l="${i}" data-q="x">Retirer</button></p></div>`).join('')}</div><button class="wide" id="l-plus">Ajouter un accord</button><button class="wide main" id="l-ok">Enregistrer</button>`);
    $('l-plus').onclick = () => Feuilles.prendre('Ajouter un accord', a => { L.push({ a, p: L.at(-1)?.p || '........' }); Feuilles.lignes(id, L); $('corps').scrollTop = 9999; }, () => Feuilles.lignes(id, L));
    $('l-l').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.l, l = L[i], q = b.dataset.q;
      if (b.dataset.j) { const j = +b.dataset.j, n = { '.': 'D', D: 'U', U: '.' }[l.p[j]]; l.p = l.p.slice(0, j) + n + l.p.slice(j + 1); b.innerHTML = FL[n]; return; }
      if (q === 'acc') return Feuilles.prendre('Changer d’accord', a => { l.a = a; Feuilles.lignes(id, L); }, () => Feuilles.lignes(id, L));
      if (q === '-') l.p = l.p.length > 2 ? l.p.slice(0, -2) : l.p; if (q === '+') l.p = l.p.length < 16 ? l.p + '..' : l.p; if (q === 'x') L.splice(i, 1); if (q === 'haut') [L[i - 1], L[i]] = [L[i], L[i - 1]]; re(); };
    $('l-ok').onclick = () => { mettre('songs', { ...D.songs[id], lignes: L }); tout(); Feuilles.chanson(id); };
  },
  prendre(titre, ok, retour) { // choix d'un accord dans la bibliothèque
    const T_ = accords().sort((a, b) => b.appris - a.appris); feuille(`<h2>${titre}</h2><div class="accs" id="p-l">${T_.map(a => vignette(a, 'rien')).join('')}</div><div class="duo"><button id="p-new">Nouvel accord</button><button id="p-ret">Retour</button></div>`);
    $('p-l').onclick = e => { const b = e.target.closest('.acc'); if (b) ok(b.dataset.act.slice(5)); }; $('p-ret').onclick = retour; $('p-new').onclick = () => Feuilles.accord(null, ok);
  },
  voir(id) {
    const a = accord(id); if (!a) return fermer(); const ou = chansons().filter(c => (c.lignes || []).some(l => l.a === id));
    feuille(`<div style="text-align:center"><h2>${esc(nomFr(a))} / ${esc(nomEn(a))}</h2><p class="dim">${codeDe(a)}</p></div><div class="grand">${schema(a)}</div>${a.note ? `<p class="carte" style="margin:0;white-space:pre-wrap">${esc(a.note)}</p>` : ''}${ou.length ? `<p class="dim">Dans ${ou.map(c => esc(c.name)).join(', ')}</p>` : ''}<div class="duo"><button data-act="ecouter:${id}">Écouter</button><button class="${a.appris ? '' : 'main'}" data-act="appris:${id}">${a.appris ? 'Appris, retirer' : 'Marquer appris'}</button></div><div class="duo"><button data-act="accord:${id}">Modifier</button><button data-act="accdel:${id}">Supprimer</button></div>`);
  },
  accord(id, suite) { // éditeur de schéma
    const o = id ? accord(id) : null, a = o ? { ...o, c: [...o.c], d: [...o.d], opt: [...(o.opt || [])] } : { r: 'C', q: 'maj', c: [0, 0, 0, 0, 0, 0], d: [0, 0, 0, 0, 0, 0], opt: [], note: '', var: '', appris: true };
    const j = a.c.filter(v => v > 0); a.dep = Math.max(...j, 0) <= 4 ? 1 : Math.min(...j); let doigt = 1;
    feuille(`<h2>${o ? 'Modifier l’accord' : 'Nouvel accord'}</h2><div class="duo"><label class="f">Note<select id="a-r">${Object.entries(RACINES).map(([k, n]) => `<option value="${k}" ${k === a.r ? 'selected' : ''}>${n} / ${k}</option>`).join('')}</select></label><label class="f">Type<select id="a-q">${Object.entries(QUAL).map(([k, n]) => `<option value="${k}" ${k === String(a.q) ? 'selected' : ''}>${n[1].trim()}</option>`).join('')}</select></label></div>
      <div class="choix" id="a-d">${[1, 2, 3, 4].map(n => `<button data-d="${n}">${n}</button>`).join('')}<button data-d="opt">Facultatif</button></div><p class="dim" id="a-aide"></p><div class="grand" id="a-s"></div><div class="row"><span class="grow">Première case affichée</span><span class="pas"><button data-c0="-1" aria-label="Moins">−</button><b id="a-c0"></b><button data-c0="1" aria-label="Plus">+</button></span></div>
      <label class="f">Variante<input id="a-v" maxlength="20" autocomplete="off" placeholder="Facultatif, ex. : barré" value="${esc(a.var)}"></label><label class="f">Note personnelle<textarea id="a-n" rows="2" maxlength="300">${esc(a.note)}</textarea></label><p id="a-err" role="alert" hidden></p><button class="wide main" id="a-ok">Enregistrer</button>`);
    const re = () => { $('a-s').innerHTML = schema(a, true); $('a-c0').textContent = a.dep; for (const b of $('a-d').children) b.setAttribute('aria-pressed', b.dataset.d === String(doigt)); $('a-aide').textContent = doigt === 'opt' ? 'Touche un doigt posé pour le rendre facultatif.' : `Touche une case pour poser le doigt ${doigt}. En haut, choisis à vide ou étouffée. Même doigt sur plusieurs cordes : barré.`; }; re();
    $('a-d').onclick = e => { const d = e.target.dataset.d; if (d) { doigt = d === 'opt' ? d : +d; re(); } };
    $('a-s').onclick = e => { const z = e.target.dataset; if (z.i === undefined) return; const i = +z.i, v = +z.c;
      if (!v) { a.c[i] = a.c[i] === 0 ? -1 : 0; a.d[i] = 0; a.opt = a.opt.filter(x => x !== i); }
      else if (doigt === 'opt') { if (a.c[i] === v) a.opt = a.opt.includes(i) ? a.opt.filter(x => x !== i) : [...a.opt, i]; }
      else if (a.c[i] === v && a.d[i] === doigt) { a.c[i] = 0; a.d[i] = 0; a.opt = a.opt.filter(x => x !== i); } else { a.c[i] = v; a.d[i] = doigt; } re(); };
    $('corps').querySelector('.pas').onclick = e => { const k = +e.target.dataset.c0; if (k) { a.dep = clamp(a.dep + k, 1, 15); re(); } };
    $('a-ok').onclick = () => { if (!a.c.some(v => v > 0)) { $('a-err').textContent = 'Place au moins un doigt.'; $('a-err').hidden = false; return; } delete a.dep; const n = { ...a, id: a.id || uid('a'), cree: a.cree || Date.now(), r: $('a-r').value, q: $('a-q').value, var: $('a-v').value.trim(), note: $('a-n').value.trim() }; mettre('accords', n); tout(); suite ? suite(n.id) : Feuilles.voir(n.id); };
  },
  changer(id) { const A = accordsDe(D.songs[id]), V = []; A.forEach((a, i) => A.slice(i + 1).forEach(b => V.push([a, b]))); const G = defis(); feuille(`<h2>Quel changement ?</h2><div>${V.map(([a, b]) => { const g = G.find(g => g.cle === [a, b].sort().join('|')); return `<button class="carte" data-act="paire:${a},${b}"><span class="row"><b class="grow">${esc(nomEn(accord(a)))} ↔ ${esc(nomEn(accord(b)))}</b><b>${g ? g.best + ' / min' : 'Jamais essayé'}</b></span></button>`; }).join('')}</div>`); },
  seance(mode, x) { // fin, ajout, modif
    const c = x || (mode === 'fin' ? { id: S.id, at: S.at, day: jTxt(jourDe(new Date(S.at))), min: Math.max(1, Math.round(ecoule() / 60000)), song: S.chg && !S.metro ? CHG.id : M.song, lo: S.lo, hi: S.hi, tempo: S.hi || 0 } : { id: uid('s'), at: Date.now(), day: jTxt(auj()), min: C.but, song: null, main: true });
    let feel = c.feel || 0; const L = triChansons(); if (!L.some(m => m.id === CHG.id)) L.push(CHG);
    feuille(`<h2>${{ fin: 'Bien joué', ajout: 'Ajouter une séance', modif: 'Modifier la séance' }[mode]}</h2><div class="duo"><label class="f">Durée en minutes<input id="f-min" inputmode="numeric" maxlength="4" value="${c.min}"></label><label class="f">Jour<input id="f-day" type="date" max="${jTxt(auj())}" value="${esc(c.day)}"></label></div>
      <label class="f">Musique ou exercice<select id="f-song"><option value="">Séance libre</option>${[['musique', 'Musiques'], ['exo', 'Exercices']].map(([k, n]) => { const x = L.filter(m => genre(m) === k); return x.length ? `<optgroup label="${n}">${x.map(m => `<option value="${m.id}" ${m.id === c.song ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
      <label class="f" id="f-tl">Tempo tenu proprement<input id="f-tempo" inputmode="numeric" maxlength="3" value="${c.tempo || ''}" placeholder="Facultatif"></label>
      <div class="f"><p style="font-size:15px;font-weight:600;margin-bottom:5px">C’était comment ?</p><div class="choix" id="f-feel">${['Difficile', 'Correct', 'Facile'].map((n, i) => `<button data-f="${i + 1}" aria-pressed="${feel === i + 1}">${n}</button>`).join('')}</div></div>
      <label class="f">Note<textarea id="f-note" rows="2" maxlength="500" placeholder="À retravailler la prochaine fois…">${esc(c.note)}</textarea></label><p id="f-err" role="alert" hidden></p><button class="wide main" id="f-ok">Enregistrer</button>${mode === 'ajout' ? '' : `<button class="txt" id="f-del">${mode === 'fin' ? 'Ne pas garder cette séance' : 'Supprimer'}</button>`}`);
    const maj = () => { const v = $('f-song').value; $('f-tl').hidden = !v || v === CHG.id || sansT(D.songs[v]); }; $('f-song').onchange = maj; maj();
    $('f-feel').onclick = e => { const v = +e.target.dataset.f; if (!v) return; feel = feel === v ? 0 : v; [...$('f-feel').children].forEach((b, i) => b.setAttribute('aria-pressed', feel === i + 1)); };
    $('f-ok').onclick = () => {
      const min = Math.round(+$('f-min').value.replace(',', '.')), day = $('f-day').value, song = $('f-song').value || null, tp = song && !$('f-tl').hidden ? +$('f-tempo').value || 0 : 0;
      const m = !(min >= 1 && min <= 1440) ? 'La durée va de 1 à 1440 minutes.' : !/^\d{4}-\d\d-\d\d$/.test(day) || jNum(day) > auj() ? 'Choisis un jour passé ou aujourd’hui.' : tp && !(tp >= MIN && tp <= MAX) ? `Un tempo va de ${MIN} à ${MAX}.` : ''; if (m) { $('f-err').textContent = m; $('f-err').hidden = false; return; }
      const av = stats(), n0 = av.niv, b0 = new Set(badges().filter(b => b.ok).map(b => b.id)), jour0 = av.jour;
      if (song === CHG.id && (!D.songs[song] || D.songs[song].del)) mettre('songs', { ...CHG, acc: [...CHG.acc], cree: Date.now() });
      mettre('sessions', { id: c.id, at: c.at, day, min, song, what: song ? D.songs[song].name : c.what || '', tempo: tp, lo: c.lo || 0, hi: c.hi || 0, feel, note: $('f-note').value.trim(), ...(c.main ? { main: true } : {}) });
      const so = D.songs[song]; if (so && tp > (so.best || 0)) mettre('songs', { ...so, best: tp, depart: so.depart || tp });
      if (mode === 'fin') { S = null; info = ''; gardeS(); eveil(); } tout();
      if (mode === 'modif') return fermer(); Feuilles.fete(min, n0, b0, jour0, vueT(so));
    };
    if ($('f-del')) $('f-del').onclick = () => { if (mode === 'fin') { const s = S; S = null; gardeS(); eveil(); tout(); fermer(); toast('Séance effacée', 'Annuler', () => { if (!S) { S = s; gardeS(); dessineS(); } }); } else { const o = D.sessions[c.id]; enlever('sessions', c.id); tout(); fermer(); toast('Séance supprimée', 'Annuler', () => { mettre('sessions', { ...o }); tout(); }); } };
  },
  fete(min, n0, b0, jour0, so) {
    const s = stats(), neufs = badges().filter(b => b.ok && !b0.has(b.id)), a = seuil(s.niv), z = seuil(s.niv + 1), but = jour0 < C.but && s.jour >= C.but;
    const t = s.niv > n0 ? `Niveau ${s.niv} atteint` : but ? 'Objectif du jour atteint' : s.serie > 1 ? `${s.serie} jours de suite` : 'Séance enregistrée';
    feuille(`<div class="fete"><h2>${t}</h2><p><strong>+${min}</strong><br>${min > 1 ? 'minutes' : 'minute'}${so ? ' sur ' + esc(so.name) : ''}</p>${so && so.but && so.best >= so.but ? `<p>Tempo visé atteint : ${so.but} BPM.</p>` : ''}<div style="width:100%"><b>Niveau ${s.niv}</b> · ${rang(s.niv)}<div class="barre"><i style="width:${(s.total - a) / (z - a) * 100}%"></i></div><span class="dim">Encore ${duree(z - s.total)} avant le niveau ${s.niv + 1}</span></div>${neufs.length ? `<div class="badges" style="width:100%;grid-template-columns:repeat(${Math.min(3, neufs.length)},1fr)">${neufs.map(medaille).join('')}</div>` : ''}</div><button class="wide main" data-act="fermer">Continuer</button>`);
    if (C.feter && (neufs.length || but || s.niv > n0)) confettis();
  },
  jour(j) { const L = stats().L.filter(s => jNum(s.day) === j); feuille(`<h2 style="text-transform:capitalize">${fmt(j, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><div>${L.map(ligne).join('') || '<p>Pas de séance ce jour-là.</p>'}</div>`); },
  sync() {
    const c = Sync.conf(), moi = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
    feuille(c ? `<h2>Sauvegarde en ligne</h2><p>Dépôt privé : <b>${esc(c.depot)}</b></p><button class="wide main" data-act="syncmaint">Synchroniser maintenant</button><button class="txt" data-act="syncfin">Déconnecter cet appareil</button>` :
      `<h2>Sauvegarde en ligne</h2><p>Ton historique est copié dans un dépôt GitHub privé, et suit sur tes autres appareils.</p><ol><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Crée une clé GitHub</a>, avec une expiration d’un an.</li><li>« Repository access » : <b>Only select repositories</b>, puis uniquement le dépôt de données ci-dessous.</li><li>« Permissions » : ajoute <b>Contents</b> en <b>Read and write</b>.</li><li>Copie la clé et colle-la ici.</li></ol><label class="f">Dépôt privé<input id="y-dep" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(moi ? moi + '/tempo-donnees' : '')}" placeholder="compte/tempo-donnees"></label><label class="f">Clé<input id="y-cle" type="password" autocomplete="off" placeholder="github_pat_…"></label><p id="y-err" role="alert" hidden></p><button class="wide main" id="y-ok">Connecter</button><p class="dim">La clé reste sur cet appareil. Elle n’est jamais mise dans les sauvegardes.</p>`);
    if ($('y-ok')) $('y-ok').onclick = async e => { const depot = $('y-dep').value.trim(), cle = $('y-cle').value.trim(), er = t => { $('y-err').textContent = t; $('y-err').hidden = false; }; if (!/^[\w.-]+\/[\w.-]+$/.test(depot) || !cle) return er('Indique le dépôt (compte/nom) et la clé.');
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Connexion…'; LS.set('sync', { depot, cle });
      try { const r = await Sync.api(`https://api.github.com/repos/${depot}`); if (r.ok && (await r.json()).private === false) { LS.del('sync'); b.disabled = false; b.textContent = 'Connecter'; return er('Ce dépôt est public. Choisis un dépôt privé pour tes données.'); } } catch {}
      await Sync.lancer(); if (Sync.etat === 'ok') { fermer(); toast('Sauvegarde en ligne activée.'); Vues.reglages(); } else { LS.del('sync'); b.disabled = false; b.textContent = 'Connecter'; er(Sync.etat); } };
  },
  accueil() {
    const ios = /iPhone|iPad/.test(navigator.userAgent) && !installee();
    feuille(`<h2>Bienvenue dans Tempo</h2>${ios ? '<p><b>Installe-la d’abord :</b> touche Partager, puis « Sur l’écran d’accueil ». L’app installée a son propre historique, séparé de Safari.</p>' : ''}<p>Combien de temps veux-tu jouer par jour ?</p>${choix('but', [10, 15, 20, 30, 45, 60].map(m => [m, m + ' min']), C.but)}<p>Ton ambiance</p>${themes()}<button class="wide main" data-act="fermer">C’est parti</button>`, () => LS.set('vu', true));
    $('corps').querySelector('.themes').style.margin = 0;
  }
};
const installee = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
const triChansons = () => { const s = stats().parChanson; return chansons().sort((a, b) => (s[b.id]?.last || 0) - (s[a.id]?.last || 0) || (b.cree || 0) - (a.cree || 0)); };
function charger(id, aller = true) { const c = D.songs[id]; if (on) arreter(); if (!c || c.del) M.song = null; else { M.song = id; if (c.acc?.length === c.beats) { M.beats = c.beats; M.acc = [...c.acc]; } if (SUBS[c.sub]) M.sub = c.sub; if (!sansT(c)) { if (c.best) poserTempo(c.best); if (c.but) M.ramp.but = c.but; } } gardeM(); dessineBeats(); Vis.creer(); dessineJeu(); if (aller) aller_('jouer'); }
function courbe(p, but, titre = 'Tempo tenu, séance après séance', unite = ' BPM') { if (!p || p.length < 2) return ''; p = p.slice(-30); const v = p.map(x => x[1]).concat(but || []), a = Math.min(...v) - 4, z = Math.max(...v) + 4, X = i => 8 + i / (p.length - 1) * 304, Y = b => 92 - (b - a) / (z - a) * 80; return `<div><p class="dim">${titre}</p><svg viewBox="0 0 320 100" style="width:100%;display:block" role="img" aria-label="De ${p[0][1]} à ${p.at(-1)[1]}${unite}">${but ? `<path d="M0 ${Y(but)}H320" stroke="var(--ink)" stroke-dasharray="4 5" opacity=".5"/>` : ''}<path d="M${p.map((x, i) => X(i) + ' ' + Y(x[1])).join('L')}" fill="none" stroke="var(--hot)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(p.length - 1)}" cy="${Y(p.at(-1)[1])}" r="6" fill="var(--hot)"/></svg><div class="row dim"><span class="grow">${p[0][1]}${unite}</span><span>${p.at(-1)[1]}${unite}</span></div></div>`; }
const teinte = b => 'var(--c' + (/^(s\d|plein|ret)/.test(b.id) ? 4 : /^(h\d|long)/.test(b.id) ? 1 : /^(rep|but|g20|[ac]\d)/.test(b.id) ? 2 : /^(mat|soir)/.test(b.id) ? 3 : 5) + ')';
const medaille = b => `<div class="${b.ok ? '' : 'non'}"><svg viewBox="0 0 80 80" aria-hidden="true"><path d="M40 4l31 18v36L40 76 9 58V22z" fill="${b.ok ? teinte(b) : 'none'}" stroke="var(--ink)" stroke-width="${b.ok ? 0 : 2.5}" stroke-dasharray="${b.ok ? 0 : '5 5'}"/>${b.ok ? '<path d="M40 11l25 14.500v29L40 69 15 54.500v-29z" fill="none" stroke="var(--bg)" stroke-width="2" opacity=".55"/>' : ''}<text x="40" y="47" text-anchor="middle" font-size="19" font-weight="800" fill="${b.ok ? 'var(--bg)' : 'var(--ink)'}">${b.sigle}</text></svg><b>${b.nom}</b><small>${b.ok ? b.quoi : b.max > 1 ? (b.max >= 60 && b.id[0] === 'h' ? `${duree(b.v)} sur ${duree(b.max)}` : `${b.v} sur ${b.max}`) + ' · ' + b.quoi : b.quoi}</small></div>`;
const ligne = s => `<button class="carte" data-act="seance:${esc(s.id)}"><span class="row"><b class="grow">${esc(nomDe(s))}</b><b>${duree(+s.min)}</b></span><small>${fmt(jNum(s.day), { weekday: 'short', day: 'numeric', month: 'short' })}${sansT(D.songs[s.song]) ? '' : s.tempo ? ` · ${+s.tempo} BPM` : s.hi ? ` · ${s.lo && s.lo !== s.hi ? +s.lo + ' à ' : ''}${+s.hi} BPM` : ''}${s.feel ? ' · ' + (['Difficile', 'Correct', 'Facile'][s.feel - 1] || '') : ''}${s.note ? '<br>' + esc(s.note) : ''}</small></button>`;
const themes = () => `<div class="themes">${Object.entries(TH).map(([k, t]) => `<button data-act="theme:${k}" aria-pressed="${k === C.theme}" style="background:${t[1]};color:${t[2]}"><i style="background:${t[4] === t[2] ? t[6] : t[4]}"></i>${t[0]}</button>`).join('')}</div>`;
function confettis() { if (calme.matches) return; const c = ['var(--main)', 'var(--hot)', 'var(--card)', 'var(--ink)']; for (let i = 0; i < 36; i++) { const e = document.createElement('i'); e.className = 'conf'; e.style.cssText = `left:${Math.random() * 100}%;background:${c[i % 4]};--x:${Math.random() * 120 - 60}px;animation-delay:${Math.random() * .5}s`; document.body.append(e); setTimeout(() => e.remove(), 3100); } }

/* ---------- tablatures ---------- */
const Tab = {
  // Chaque page devient une image nette, sans marges ni grands vides : bien plus rapide à afficher qu'un PDF.
  nettoyer(c) {
    const w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, lig = new Uint16Array(h), col = new Uint16Array(w); let noirs = 0;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] + d[i + 1] + d[i + 2] < 570) { lig[y]++; col[x]++; noirs++; }
    if (!noirs || noirs > w * h * .35) return c; // page vide, ou photo sur fond sombre : on n'y touche pas
    let g = 0, dr = w - 1; while (g < dr && col[g] < 3) g++; while (dr > g && col[dr] < 3) dr--; const m = Math.round(w * .015); g = Math.max(0, g - m); dr = Math.min(w, dr + m);
    const vide = Math.round(h * .035), seg = []; let y = 0; // on raccourcit seulement les bandes entièrement blanches
    while (y < h) { while (y < h && lig[y] < 2) y++; if (y >= h) break; const a = y; let blanc = 0; for (; y < h && blanc < vide; y++) blanc = lig[y] < 2 ? blanc + 1 : 0; seg.push([a, y - blanc]); }
    if (!seg.length) return c; const jeu = Math.round(vide * .5), haut = seg.reduce((t, [a, b]) => t + b - a + 1 + 2 * jeu, 0), o = document.createElement('canvas'); o.width = dr - g; o.height = haut; const k = o.getContext('2d'); k.fillStyle = '#fff'; k.fillRect(0, 0, o.width, haut);
    let p = 0; for (const [a, b] of seg) { k.drawImage(c, g, a, dr - g, b - a + 1, 0, p + jeu, dr - g, b - a + 1); p += b - a + 1 + 2 * jeu; }
    const im = k.getImageData(0, 0, o.width, haut), q = im.data; for (let i = 0; i < q.length; i++) if (i % 4 !== 3) q[i] = q[i] > 243 ? 255 : Math.max(0, 255 - (255 - q[i]) * 1.8); k.putImageData(im, 0, 0); return o; // traits pâles renforcés
  },
  toile(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const k = c.getContext('2d', { willReadFrequently: true }); k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height); return [c, k]; },
  async garder(c) { const id = 'f' + uid(''), n = this.nettoyer(c); await Img.ecrire(id, n.toDataURL('image/jpeg', .8)); c.width = n.width = 0; return id; },
  async importer(fichiers, dire) {
    const ids = [];
    for (const f of fichiers) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        let L; try { L = await import('./pdf/pdf.min.mjs'); } catch { throw new Error('Il faut internet pour le tout premier PDF. Réessaie une fois connecté.'); }
        L.GlobalWorkerOptions.workerSrc = './pdf/pdf.worker.min.mjs';
        let d; try { d = await L.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe.' : 'Ce PDF n’a pas pu être lu.'); }
        if (d.numPages > 40) { d.destroy(); throw new Error(`Ce PDF fait ${d.numPages} pages. Le maximum est 40.`); }
        for (let i = 1; i <= d.numPages; i++) { dire(`Page ${i} sur ${d.numPages}…`); const p = await d.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1900 / Math.min(v0.width, v0.height * 1.5) }), [c, k] = this.toile(v.width, v.height); await p.render({ canvasContext: k, viewport: v }).promise; ids.push(await this.garder(c)); p.cleanup(); }
        d.destroy();
      } else { dire('Lecture de l’image…'); const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); const e = Math.min(1, 1900 / Math.min(i.naturalWidth, i.naturalHeight)), [c, k] = this.toile(i.naturalWidth * e, i.naturalHeight * e); k.drawImage(i, 0, 0, c.width, c.height); ids.push(await this.garder(c)); } catch { throw new Error('Cette image n’a pas pu être lue.'); } finally { URL.revokeObjectURL(u); } }
    }
    return ids;
  },
  choisir(id) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,image/*'; i.multiple = true; i.hidden = true; document.body.append(i); i.oncancel = () => i.remove();
    i.onchange = async () => { const f = [...i.files]; i.remove(); if (!f.length) return; const no = nF + 1, dire = t => { if ($('t-dire')) $('t-dire').textContent = t; };
      feuille('<div class="fete"><h2>Préparation de la tablature</h2><p id="t-dire">Ouverture…</p></div>');
      try { const tab = await this.importer(f, dire), c = D.songs[id]; if (!c || c.del) return; mettre('songs', { ...c, tab }); tout(); if (nF === no) Feuilles.chanson(id); toast('Tablature ajoutée.'); }
      catch (e) { if (nF === no) Feuilles.chanson(id); toast(e?.name === 'QuotaExceededError' ? 'Plus assez de place sur l’appareil.' : e?.message || 'Import impossible.'); } };
    i.click();
  }
};
const Lecteur = {
  id: null, z: 1, av: 0, pos: 0, gel: 0, regl: Object.assign({ nuit: false, tourne: false }, LS.get('lecteur', {})),
  ouvrir(id) {
    const c = D.songs[id]; if (!c || !tabDe(c).length) return; if (M.song !== id) charger(id, false);
    this.id = id; this.z = 1; this.av = 0; $('toast').hidden = true; $('l-titre').textContent = c.name; $('l-bpm').textContent = M.bpm; $('l-vit').textContent = this.vit(); $('lecteur').hidden = false; $('lecteur').classList.remove('nu'); this.pages(); this.poser(); this.defiler(false); dessineJeu(); dessineS(); eveil(); $('l-pages').scrollTop = 0; $('l-x').focus({ preventScroll: true });
  },
  fermer() { if (!this.id) return; this.defiler(false); this.id = null; $('lecteur').hidden = true; $('l-pages').innerHTML = ''; eveil(); if (onglet !== 'jouer') Vues[onglet](); },
  pages() { const c = D.songs[this.id]; if (!c) return; const t = $('l-pages').scrollTop; $('l-pages').innerHTML = `<div>${tabDe(c).map((f, i) => `<img data-f="${esc(f)}" alt="Page ${i + 1}" hidden>`).join('')}<p id="l-manque" hidden>Certaines pages n’ont pas encore été reçues sur cet appareil. Elles arriveront avec la sauvegarde en ligne.</p></div>`; Img.poser($('l-pages')); Promise.all(tabDe(c).map(f => Img.lire(f).catch(() => null))).then(v => { if ($('l-manque')) $('l-manque').hidden = v.every(Boolean); if (t) requestAnimationFrame(() => { $('l-pages').scrollTop = t; }); }); },
  poser() { // rotation faite par l'app : marche même quand l'orientation de l'iPhone est verrouillée
    const l = $('lecteur'), rot = this.regl.tourne && innerHeight > innerWidth; l.classList.toggle('tourne', rot); l.classList.toggle('nuit', this.regl.nuit); l.style.width = rot ? innerHeight + 'px' : ''; l.style.height = rot ? innerWidth + 'px' : ''; l.style.setProperty('--z', this.z); $('l-rot').setAttribute('aria-pressed', rot); $('l-nuit').setAttribute('aria-pressed', this.regl.nuit); return rot;
  },
  regler(k) { const p = $('l-pages'), y = p.scrollTop / Math.max(1, p.scrollHeight); this.regl[k] = !this.regl[k]; LS.set('lecteur', this.regl); if (k === 'tourne') this.z = 1; this.poser(); if (k === 'tourne') requestAnimationFrame(() => { p.scrollTop = y * p.scrollHeight; this.pos = p.scrollTop; }); },
  zoom(z, x, y) { const p = $('l-pages'), a = this.z; z = clamp(z, 1, 4); if (z === a) return; const X = (p.scrollLeft + x) / a, Y = (p.scrollTop + y) / a; this.z = z; $('lecteur').style.setProperty('--z', z); p.scrollLeft = X * z - x; p.scrollTop = Y * z - y; this.pos = p.scrollTop; },
  vit() { return clamp(Math.round(D.songs[this.id]?.vit) || 5, 1, 20); },
  vitesse(d) { const v = clamp(this.vit() + d, 1, 20); if (v === this.vit()) return; mettre('songs', { ...D.songs[this.id], vit: v }); $('l-vit').textContent = v; },
  defiler(v = !this.av) { this.av = v ? performance.now() : 0; $('l-def').setAttribute('aria-pressed', !!v); $('l-def').ariaLabel = v ? 'Arrêter le défilement' : 'Faire défiler'; $('l-vits').hidden = !v; if (v) { this.pos = $('l-pages').scrollTop; const pas = t => { if (!this.av || !this.id) return; const p = $('l-pages'), dt = Math.min(100, t - this.av); this.av = t; if (t > this.gel) { this.pos += dt / 1000 * this.vit() * .003 * p.clientWidth * this.z; p.scrollTop = this.pos; if (this.pos >= p.scrollHeight - p.clientHeight) return this.defiler(false); } else this.pos = p.scrollTop; requestAnimationFrame(pas); }; requestAnimationFrame(t => { this.av = t; pas(t); }); } }
};
{ // gestes du lecteur : pincer pour agrandir, toucher pour cacher les boutons
  const p = $('l-pages'), pt = t => { const r = $('lecteur').classList.contains('tourne'); return r ? [t.clientY, innerWidth - t.clientX] : [t.clientX, t.clientY]; }; let d0 = 0, z0 = 1, bouge = 0, tap = null;
  const ecart = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  p.addEventListener('touchstart', e => { Lecteur.gel = Infinity; if (e.touches.length === 2) { d0 = ecart(e); z0 = Lecteur.z; bouge = 1; } }, { passive: true });
  p.addEventListener('touchmove', e => { if (e.touches.length === 2 && d0) { const [a, b] = pt(e.touches[0]), [c, d] = pt(e.touches[1]); Lecteur.zoom(z0 * ecart(e) / d0, (a + c) / 2, (b + d) / 2); } }, { passive: true });
  for (const v of ['touchend', 'touchcancel']) p.addEventListener(v, e => { if (e.touches.length < 2) d0 = 0; if (!e.touches.length) Lecteur.gel = performance.now() + 700; }, { passive: true });
  p.addEventListener('click', e => { if (bouge) { bouge = 0; return; } clearTimeout(tap); if (tap) { tap = null; const [x, y] = pt(e); Lecteur.zoom(Lecteur.z > 1.05 ? 1 : 2, x, y); return; } tap = setTimeout(() => { tap = null; $('lecteur').classList.toggle('nu'); }, 260); });
  addEventListener('resize', () => { if (Lecteur.id) Lecteur.poser(); });
}

/* ---------- vues ---------- */
let onglet = 'jouer', sousVue = 'apercu', sousRep = LS.get('rep', 'musique') === 'exo' ? 'exo' : 'musique', mois = null, nb = 20, fam = 'tout', filtre = 'tout';
const FL = { D: '↓', U: '↑', '.': '·' };
const ligneStrum = l => `<div class="strum"><b>${esc(nomEn(accord(l.a)))}</b><div>${/[DU]/.test(l.p) ? [...l.p].map(x => `<span class="${x === '.' ? 'v' : ''}">${FL[x]}</span>`).join('') : ''}</div></div>`;
const Vues = {
  jouer() { dessineJeu(); dessineS(); },
  morceaux() {
    const L = triChansons(), s = stats().parChanson, x = sousRep === 'exo', M_ = L.filter(c => c.id !== CHG.id && genre(c) === sousRep && (x || filtre === 'tout' || jeuDe(c) === filtre || jeuDe(c) === 'deux')), G = x ? defis() : [];
    const carte = o => { const c = vueT(o); return `<button class="carte ${x ? '' : 'avecp'}" data-act="chanson:${c.id}">${x ? '' : pochette(c, 58)}<span class="corps"><span class="row"><b class="grow">${esc(c.name)}</b><b>${c.best ? c.best + (c.but ? ' / ' + c.but : ' BPM') : c.but ? 'Visé ' + c.but : ''}</b></span>${c.but ? `<div class="barre"><i style="background:var(--c${x ? 2 : 1});width:${Math.min(100, (c.best || 0) / c.but * 100)}%"></i></div>` : ''}<small>${c.artiste && !x ? esc(c.artiste) + ' · ' : ''}${s[c.id] ? duree(s[c.id].min) + ' · ' + (stats().t - s[c.id].last ? 'il y a ' + (stats().t - s[c.id].last) + ' j' : 'joué aujourd’hui') : 'Pas encore travaillé'}</small>${!x && (capoDe(c) || tabDe(c).length && jeuDe(c) !== 'acc') ? `<small class="puces">${capoDe(c) ? `<i>Capo ${capoDe(c)}</i>` : ''}${tabDe(c).length && jeuDe(c) !== 'acc' ? '<i>Tablature</i>' : ''}</small>` : ''}${!x && accordsDe(c).length && filtre !== 'solo' ? `<small class="puces">${accordsDe(c).slice(0, 6).map(i => `<i>${esc(nomEn(accord(i)))}</i>`).join('')}</small>` : ''}</span></button>`; };
    const defi = `${G.map(g => `<button class="carte" data-act="defi:${esc(g.dernier.id)}"><span class="row"><b class="grow">${esc(g.nom)}</b><b>${g.best} / min</b></span><small>Changements d’accords · ${g.pts.length} essai${g.pts.length > 1 ? 's' : ''}</small></button>`).join('')}<button class="carte row" data-act="outil:timer" style="display:flex">${ico('chrono')}<span class="grow"><b>Changements d’accords</b><br><small>${s[CHG.id] ? duree(s[CHG.id].min) + ' de travail' : 'Autant que possible avant l’alarme'}</small></span>${ico('av')}</button>`;
    const groupes = Object.entries(x ? CATS : ETATS).map(([k, n]) => { const l = M_.filter(c => (x ? catDe(c) : etatDe(c)) === k).map(carte).join('') + (x && k === 'accords' ? defi : ''); return l ? `<p class="titre" style="margin-top:20px">${n}</p>${l}` : ''; }).join('');
    $('v-morceaux').innerHTML = `<div class="row" style="padding:8px 0 14px"><h1 class="grow">Répertoire</h1><button class="ic main" data-act="nouveau:${sousRep}" aria-label="${x ? 'Ajouter un exercice' : 'Ajouter une musique'}">${ico('plus')}</button></div><div class="seg" style="margin-bottom:0">${[['musique', 'Musiques'], ['exo', 'Exercices']].map(([k, n]) => `<button data-act="rep:${k}" aria-pressed="${k === sousRep}">${n}</button>`).join('')}</div>${!x && L.some(c => genre(c) === 'musique') ? `<div class="filtres">${[['tout', 'Toutes'], ['acc', 'Accompagnement'], ['solo', 'Solo']].map(([k, n]) => `<button data-act="filtre:${k}" aria-pressed="${k === filtre}">${n}</button>`).join('')}</div>` : ''}` + (groupes || filtre !== 'tout' && !x && L.some(c => genre(c) === 'musique') && '<p class="dim" style="margin-top:24px">Aucune musique ici pour l’instant.</p>' || `<div class="vide" style="padding-top:6vh"><svg viewBox="0 0 24 24" fill="none" stroke="var(--c1)" stroke-width="1.200" stroke-linejoin="round" aria-hidden="true">${P.morceaux}</svg><h2>Les musiques que tu veux apprendre</h2><p>Ajoute-en une avec son tempo visé. Tu verras ta progression à chaque séance.</p><button class="wide main" data-act="nouveau:musique">Ajouter une musique</button></div>`); Img.poser($('v-morceaux'));
  },
  apprendre() {
    const A = accords(), ap = A.filter(a => a.appris).length, V = A.filter(a => fam === 'tout' || (fam === 'appris' ? a.appris : famDe(a) === fam)), H = $('v-apprendre');
    H.innerHTML = `<div class="row" style="padding:8px 0 4px"><h1 class="grow">Accords</h1><button class="ic main" data-act="accord" aria-label="Ajouter un accord">${ico('plus')}</button></div><p>${ap} appris sur ${A.length}</p><div class="barre" style="margin-bottom:14px"><i style="background:var(--c5);width:${ap / Math.max(1, A.length) * 100}%"></i></div><div class="filtres">${[['tout', 'Tous'], ['appris', 'Appris'], ...Object.entries(FAM)].map(([k, n]) => `<button data-act="fam:${k}" aria-pressed="${k === fam}">${n}</button>`).join('')}</div><div class="accs">${V.map(a => vignette(a, 'voir')).join('')}</div>${V.length ? '' : '<p>Touche un accord, puis « Marquer appris », pour le retrouver ici.</p>'}`;
  },

  suivi() {
    const s = stats(), t = s.t, H = $('v-suivi'), haut = H.scrollTop; let h = `<h1>Progrès</h1><div class="seg">${[['apercu', 'Aperçu'], ['seances', 'Séances'], ['badges', 'Badges']].map(([k, n]) => `<button data-act="sous:${k}" aria-pressed="${k === sousVue}">${n}</button>`).join('')}</div>`;
    if (sousVue === 'apercu') {
      const W = [...Array(7)].map((_, i) => [lundi(t) + i, s.J[lundi(t) + i] || 0]), mx = Math.max(C.but, ...W.map(w => w[1])), d = new Date(t * 864e5);
      mois ||= [d.getUTCFullYear(), d.getUTCMonth()]; const [y, m] = mois, j1 = Date.UTC(y, m, 1) / 864e5, nj = Date.UTC(y, m + 1, 1) / 864e5 - j1, dec = j1 - lundi(j1), ici = y === d.getUTCFullYear() && m === d.getUTCMonth();
      const top = Object.entries(s.parChanson).sort((a, b) => b[1].min - a[1].min).slice(0, 5), a = seuil(s.niv), z = seuil(s.niv + 1);
      h += `<div class="hero"><div><strong style="color:var(--${s.jour >= C.but ? 'c5' : 'ink'})">${s.jour}</strong>min sur ${C.but} aujourd’hui</div><div><strong>${ico('feu')}${s.serie}</strong>${s.serie > 1 ? 'jours de suite' : 'jour de suite'}</div></div><div class="barre"><i style="background:var(--c5);width:${Math.min(100, s.jour / C.but * 100)}%"></i></div>
      <div class="bloc carte" style="margin-bottom:0"><b style="color:var(--c3)">Niveau ${s.niv}</b> · ${rang(s.niv)}<div class="barre"><i style="background:var(--c3);width:${(s.total - a) / (z - a) * 100}%"></i></div><small>Encore ${duree(z - s.total)} avant le niveau ${s.niv + 1}</small></div>
      <div class="bloc"><h2>Cette semaine</h2><div id="sem">${W.map(([j, v]) => `<div class="${v >= C.but ? 'ok' : ''} ${j > t ? 'futur' : ''}"><u>${[['libre', 'libre'], ['exo', 'exo'], ['musique', 'musique']].map(([k, n]) => s.JT[j]?.[k] ? `<i class="${n}" style="height:${s.JT[j][k] / mx * 100}%"></i>` : '').join('')}</u><b>${j > t ? '' : v}</b>${j === t ? '<b>' : ''}${fmt(j, { weekday: 'short' }).replace('.', '')}${j === t ? '</b>' : ''}</div>`).join('')}</div><div class="legende"><span class="pt musique">Musiques</span><span class="pt exo">Exercices</span><span class="pt libre">Libre</span></div><div class="trois"><div><b>${duree(s.sem)}</b>cette semaine</div><div><b>${duree(s.total)}</b>au total</div><div><b>${s.nJours}</b>${s.nJours > 1 ? 'jours joués' : 'jour joué'}</div></div></div>
      <div class="bloc"><div class="row" style="margin-bottom:8px"><button class="ic" data-act="mois:-1" aria-label="Mois précédent">${ico('ar')}</button><h2 class="grow" style="text-align:center;text-transform:capitalize">${fmt(j1, { month: 'long', year: 'numeric' })}</h2><button class="ic" data-act="mois:1" aria-label="Mois suivant" ${ici ? 'disabled' : ''}>${ico('av')}</button></div><div id="cal">${[...'LMMJVSD'].map(c => `<small>${c}</small>`).join('')}${'<span></span>'.repeat(dec)}${[...Array(nj)].map((_, i) => { const j = j1 + i, v = s.J[j] || 0; return `<button data-act="jour:${j}" class="${v >= C.but ? 'p2' : v ? 'p1' : ''} ${j === t ? 'now' : ''}" aria-label="${i + 1}, ${v} minutes" ${j > t ? 'disabled' : ''}>${i + 1}</button>`; }).join('')}</div></div>
      ${top.length ? `<div class="bloc"><h2>Où passe ton temps</h2>${top.map(([id, c]) => `<div style="margin-bottom:10px"><span class="row"><b class="grow" style="overflow-wrap:anywhere">${esc(D.songs[id].name)}</b>${duree(c.min)}</span><div class="barre"><i style="background:var(--c${genre(D.songs[id]) === 'exo' ? 2 : 1});width:${c.min / top[0][1].min * 100}%"></i></div></div>`).join('')}</div>` : ''}
      <div class="bloc"><h2>Records</h2><div class="deux rec">${[['feu', 4, s.record + ' j', 'meilleure série'], ['chrono', 1, duree(s.maxS), 'plus longue séance'], ['jour', 2, duree(s.maxJ), 'meilleure journée'], ['cal', 3, duree(s.maxSem), 'meilleure semaine']].map(([i, c, v, n]) => `<div style="--c:var(--c${c})"><em>${ico(i)}</em><b>${v}</b>${n}</div>`).join('')}</div></div>`;
    } else if (sousVue === 'seances') h += `<button class="wide" style="margin-bottom:14px" data-act="ajout">Ajouter une séance à la main</button>${s.L.slice(0, nb).map(ligne).join('') || '<div class="vide"><h2>Aucune séance</h2><p>Lance le métronome et joue. Ta séance se retrouvera ici.</p><button class="wide main" data-act="tab:jouer">Aller jouer</button></div>'}${s.L.length > nb ? '<button class="wide" data-act="plus">Afficher plus</button>' : ''}`;
    else { const B = badges(); h += `<p style="margin-bottom:16px"><b>${B.filter(b => b.ok).length} sur ${B.length}</b> obtenus</p><div class="badges">${[...B].sort((a, b) => b.ok - a.ok).map(medaille).join('')}</div>`; }
    H.innerHTML = h; H.scrollTop = haut;
  },
  reglages() {
    const H = $('v-reglages'), haut = H.scrollTop, q = LS.get('sync.quand', 0), c = Sync.conf();
    const lig = (n, a, sous) => `<button data-act="${a}"><span class="grow">${n}${sous ? `<small>${sous}</small>` : ''}</span>${ico('av')}</button>`;
    H.innerHTML = `<h1>Réglages</h1><p class="titre">Objectif</p><div class="grp"><div><span class="grow">Par jour</span>${pas('c.but', C.but, ' min')}</div><div><span class="grow">Repos permis<small>Jours par semaine sans casser la série</small></span>${pas('c.repos', C.repos, ' j')}</div></div>
    <p class="titre">Ambiance</p>${themes()}<div class="grp" style="margin-top:-10px">${inter('c.nuit', C.nuit, 'Thème Nuit automatique', 'Quand l’iPhone passe en mode sombre')}<div><span class="grow">${choix('visuel', [['balancier', 'Balancier'], ['cercle', 'Cercle'], ['minimal', 'Minimal']], C.visuel)}</span></div>${inter('c.flash', C.flash, 'Flash sur chaque temps')}${inter('c.feter', C.feter, 'Confettis')}</div>
    <p class="titre">Boutons de l’écran Jouer</p><div class="grp">${inter('o.sig', C.outils.sig, 'Mesure')}${inter('o.sub', C.outils.sub, 'Subdivision')}${inter('o.son', C.outils.son, 'Son')}${inter('o.train', C.outils.train, 'Entraînement')}${inter('o.timer', C.outils.timer, 'Timer')}</div>
    <p class="titre">Séances</p><div class="grp">${inter('c.auto', C.auto, 'Démarrer avec le métronome')}${inter('c.lier', C.lier, 'Mettre en pause avec le métronome')}${inter('c.eveil', C.eveil, 'Garder l’écran allumé')}</div>
    <p class="titre">Données</p><div class="grp">${lig('Sauvegarde en ligne', 'sync', c ? (Sync.etat && Sync.etat !== 'ok' ? esc(Sync.etat) : q ? 'À jour, ' + new Date(q).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Connectée') : 'Pas encore activée')}${lig('Enregistrer une copie', 'export')}${lig('Restaurer une copie', 'import')}</div>
    ${installee() ? '' : '<p class="titre">Installation</p><p class="carte">Sur iPhone, ouvre cette page dans Safari, touche Partager, puis « Sur l’écran d’accueil ».</p>'}<p class="dim" style="text-align:center">Tempo 1.7</p><input type="file" id="fichier" accept="application/json,.json" hidden>`;
    H.scrollTop = haut;
    $('fichier').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const j = JSON.parse(await f.text()); if (!j.sessions || !j.songs) throw 0; const n = Object.keys(D.sessions).length; fusion(j); for (const [k, v] of Object.entries(j.images || {})) if (/^f[a-z0-9]+$/.test(k) && /^data:image\/jpeg;base64,[\w+/=]+$/.test(v)) await Img.ecrire(k, v).catch(() => {}); LS.set('sale', true); Sync.bientot(); tout(); toast(`Copie restaurée : ${Math.max(0, Object.keys(D.sessions).length - n)} séance(s) ajoutée(s).`); } catch { toast('Ce fichier n’est pas une copie de Tempo.'); } };
  }
};
const tout = () => { cache = null; theme(); Vues.jouer(); if (onglet !== 'jouer') Vues[onglet](); };
function aller_(k) { const change = k !== onglet; onglet = k; for (const v of Object.keys(Vues)) $('v-' + v).hidden = v !== k; dessineNav(); Vues[k](); if (!change || k !== 'jouer') $('v-' + k).scrollTop = 0; $('v-' + k).animate?.([{ opacity: .35 }, { opacity: 1 }], { duration: 130 }); }
const dessineNav = () => { $('nav').innerHTML = [['jouer', 'Jouer'], ['morceaux', 'Répertoire'], ['apprendre', 'Apprendre'], ['suivi', 'Progrès'], ['reglages', 'Réglages']].map(([k, n]) => `<button data-act="tab:${k}" ${k === onglet ? 'aria-current="page"' : ''}>${ico(k)}${n}</button>`).join(''); };

/* ---------- actions ---------- */
const essai = async () => { await reveiller(); if (on) return; const g = ctx.createGain(); g.gain.value = gain(); g.connect(ctx.destination); const t = ctx.currentTime + .03; [2, 1, 1].forEach((n, i) => son(t + i * .28, n, M.son, g)); };
const A = {
  tab: aller_, fermer, choisir: Feuilles.choisir, saisie: Feuilles.saisie, sync: Feuilles.sync, outil: k => Feuilles[k](), nouveau: k => Feuilles.editer(null, k), rep: k => { sousRep = k; LS.set('rep', k); Vues.morceaux(); $('v-morceaux').scrollTop = 0; },
  timergo: () => Minuteur.lancer(), timerstop: () => { Minuteur.arreter(); fermer(); }, duree: s => { T.sec = +s; gardeT(); dessineJeu(); Feuilles.timer(); }, alarme: async k => { T.alarme = k; gardeT(); Feuilles.timer(); await reveiller(); Minuteur.sonner(); },
  'tab+': id => Tab.choisir(id), 'tab-': id => { const c = D.songs[id], tab = tabDe(c); mettre('songs', { ...c, tab: [] }); tout(); Feuilles.chanson(id); toast('Tablature retirée', 'Annuler', () => { mettre('songs', { ...D.songs[id], tab }); tout(); if (!$('sheet').hidden) Feuilles.chanson(id); }); },
  lire: id => Lecteur.ouvrir(id), lfermer: () => Lecteur.fermer(), lrot: () => Lecteur.regler('tourne'), lnuit: () => Lecteur.regler('nuit'), ldef: () => Lecteur.defiler(), lvit: d => Lecteur.vitesse(+d), lplay: () => on ? arreter() : lancer(), lchrono: () => $('s-main').click(),
  voir: Feuilles.voir, accord: id => Feuilles.accord(id), fam: k => { fam = k; const f = $('v-apprendre').querySelector('.filtres').scrollLeft; Vues.apprendre(); $('v-apprendre').querySelector('.filtres').scrollLeft = f; }, filtre: k => { filtre = k; Vues.morceaux(); },
  appris: id => { const b0 = new Set(badges().filter(b => b.ok).map(b => b.id)), a = accord(id); mettre('accords', { ...a, appris: !a.appris }); tout(); Feuilles.voir(id); const n = badges().find(b => b.ok && !b0.has(b.id)); if (n) { toast(`Badge « ${n.nom} » obtenu`); if (C.feter) confettis(); } },
  accdel: id => { const a = accord(id); enlever('accords', id); tout(); fermer(); toast(`${nomEn(a)} supprimé`, 'Annuler', () => { mettre('accords', { ...a }); tout(); }); },
  ecouter: async id => { const a = accord(id); await reveiller(); if (ctx?.state !== 'running') return; const g = ctx.createGain(); g.gain.value = .5; g.connect(ctx.destination); [40, 45, 50, 55, 59, 64].forEach((m, i) => { if (a.c[i] >= 0) { const f = 440 * 2 ** ((m + a.c[i] - 69) / 12), t = ctx.currentTime + .03 + i * .045; note(t, 'triangle', f, f, 1.8, .5, g); note(t, 'sine', f * 2, f * 2, .7, .16, g); } }); },
  lignes: id => Feuilles.lignes(id), changer: Feuilles.changer, paire: s => { [T.a, T.b] = s.split(','); T.compte = true; gardeT(); Feuilles.timer(); }, slot: k => Feuilles.prendre(k === 'a' ? 'Premier accord' : 'Deuxième accord', id => { if (id === T[k === 'a' ? 'b' : 'a']) T[k === 'a' ? 'b' : 'a'] = T[k]; T[k] = id; gardeT(); Feuilles.timer(); }, () => Feuilles.timer()),
  fichejouer: id => { if (on) return arreter(); if (M.song !== id) { const v = +$('k-bpm').textContent; charger(id, false); tempo(v); } if (R) Minuteur.arreter(); lancer(); },
  defi: Feuilles.defi, defigo: id => { const g = defis().find(g => g.dernier.id === id); if (g) { T.nom = g.nom; [T.a, T.b] = g.paire || [null, null]; T.compte = true; gardeT(); } Minuteur.lancer(); }, defidel: id => { const o = D.defis[id]; enlever('defis', id); tout(); fermer(); toast('Essai supprimé', 'Annuler', () => { mettre('defis', { ...o }); tout(); }); }, modifier: id => Feuilles.editer(D.songs[id]), video: id => { Feuilles.editer(D.songs[id]); $('e-vid').focus(); $('e-vid').scrollIntoView({ block: 'center' }); }, chanson: Feuilles.chanson, paroles: Feuilles.paroles, parolesm: Feuilles.parolesm,
  charger: id => { charger(id, false); fermer(); }, travailler: id => { fermer(); charger(id); if (sansT(D.songs[id]) && !S?.since) seanceGo(); },
  effacer: id => { const o = D.songs[id]; enlever('songs', id); if (M.song === id) charger(null, false); tout(); fermer(); toast(`${o.name} supprimé`, 'Annuler', () => { mettre('songs', { ...o }); tout(); }); },
  sig: n => { M.beats = +n; M.acc = Array.from({ length: M.beats }, (_, i) => M.acc[i] ?? 1); if (beat >= M.beats) beat = 0; gardeM(); gardeRythme(); dessineBeats(); Vis.creer(); dessineJeu(); Feuilles.sig(); },
  sub: k => { M.sub = k; gardeM(); gardeRythme(); dessineJeu(); Feuilles.sub(); }, son: k => { M.son = k; gardeM(); dessineJeu(); Feuilles.son(); essai(); }, muet: k => { M.muet.mode = k; gardeM(); Feuilles.train(); },
  theme: k => { regler('theme', k); theme(); for (const b of document.querySelectorAll('.themes button')) b.setAttribute('aria-pressed', b.dataset.act === 'theme:' + k); }, visuel: k => { regler('visuel', k); Vis.creer(); Vues.reglages(); },
  but: m => { regler('but', +m); Feuilles.accueil(); dessineS(); }, sous: k => { sousVue = k; Vues.suivi(); $('v-suivi').scrollTop = 0; }, mois: d => { const x = new Date(Date.UTC(mois[0], mois[1] + +d, 1)); mois = [x.getUTCFullYear(), x.getUTCMonth()]; Vues.suivi(); },
  jour: j => Feuilles.jour(+j), seance: id => Feuilles.seance('modif', D.sessions[id]), ajout: () => Feuilles.seance('ajout'), plus: () => { nb += 40; Vues.suivi(); },
  syncmaint: async () => { fermer(); toast('Synchronisation…'); await Sync.lancer(); toast(Sync.etat === 'ok' ? 'Tout est à jour.' : Sync.etat); }, syncfin: () => { LS.del('sync'); LS.del('sync.quand'); Sync.etat = ''; fermer(); Vues.reglages(); toast('Appareil déconnecté. Tes séances restent ici.'); },
  import: () => $('fichier').click(),
  export: async () => { const images = {}; for (const id of Img.utiles()) try { images[id] = await Img.lire(id); } catch {} const nom = `tempo-${jTxt(auj())}.json`, f = new File([JSON.stringify({ v: 1, sessions: D.sessions, songs: D.songs, defis: D.defis, accords: D.accords, cfg: D.cfg, images })], nom, { type: 'application/json' }); if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
};
// Un morceau retient sa mesure, ses accents et sa subdivision.
let tr; function gardeRythme() { const id = M.song; clearTimeout(tr); tr = setTimeout(() => { const c = D.songs[id]; if (c && !c.del && id === M.song) mettre('songs', { ...c, beats: M.beats, acc: [...M.acc], sub: M.sub }); }, 800); }
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const i = b.dataset.act.indexOf(':'), k = i < 0 ? b.dataset.act : b.dataset.act.slice(0, i); A[k]?.(i < 0 ? undefined : b.dataset.act.slice(i + 1)); });
document.addEventListener('change', e => { const k = e.target.dataset?.sw; if (!k) return; const v = e.target.checked, [z, ...r] = k.split('.');
  if (z === 'c') { regler(r[0], v); theme(); eveil(); } else if (z === 'o') { regler('outils', { ...C.outils, [r[0]]: v }); dessineJeu(); }
  else if (z === 't') { T[r[0]] = v; gardeT(); if (r[0] === 'compte') setTimeout(Feuilles.timer, 160); }
  else if (r[0] === 'decompte') { M.decompte = v; gardeM(); } else { if (r[1] === 'fin') M.ramp.fin = v ? 'boucle' : 'rester'; else { M[r[0]].on = v; if (r[0] === 'ramp' && v && M.ramp.but <= M.bpm) M.ramp.but = Math.min(MAX, M.bpm + 20); if (r[0] === 'ramp') bpmJeu = depart = M.bpm; } gardeM(); dessineJeu(); if (r[1] === 'on') setTimeout(Feuilles.train, 160); } });
const PM = { 'timer.sec': [15, 15, 1800, ''], 'c.but': [5, 5, 240, ' min'], 'c.repos': [1, 0, 4, ' j'], 'ramp.but': [5, MIN, MAX, ''], 'ramp.pas': [1, 1, 20, ' BPM'], 'ramp.mes': [1, 1, 32, ' mes.'], 'muet.joue': [1, 1, 16, ' mes.'], 'muet.tait': [1, 1, 16, ' mes.'], 'muet.pct': [5, 5, 90, ' %'] };
function pm(s) { const i = s.lastIndexOf(':'), k = s.slice(0, i), d = +s.slice(i + 1), [p, a, z, u] = PM[k], [o, c] = k.split('.'), obj = o === 'c' ? C : o === 'timer' ? T : M[o], v = clamp(obj[c] + d * p, a, z); if (v === obj[c]) return false; if (o === 'c') regler(c, v); else { obj[c] = v; o === 'timer' ? gardeT() : gardeM(); } $('pv-' + k.replace('.', '-')).textContent = o === 'timer' ? mmss(v) : v + u; if (o === 'timer') for (const b of document.querySelectorAll('[data-act^="duree:"]')) b.setAttribute('aria-pressed', b.dataset.act === 'duree:' + v); o === 'c' ? dessineS() : dessineJeu(); }
// Appui long : répète sur − et +
{ let t; const stop = () => clearTimeout(t);
  document.addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-pas],[data-pm]'); if (!b) return; stop(); const f = () => b.dataset.pas ? tempo(M.bpm + +b.dataset.pas) : pm(b.dataset.pm); f(); let w = 420; const r = () => { f(); w = Math.max(45, w === 420 ? 110 : w * .93); t = setTimeout(r, w); }; t = setTimeout(r, w); });
  for (const v of ['pointerup', 'pointercancel', 'blur']) addEventListener(v, stop, true);
  document.addEventListener('click', e => { if (e.detail) return; const b = e.target.closest?.('[data-pas],[data-pm]'); if (b) b.dataset.pas ? tempo(M.bpm + +b.dataset.pas) : pm(b.dataset.pm); }); }
$('beats').addEventListener('click', e => { const i = e.target.dataset.beat; if (i === undefined) return; M.acc[i] = (M.acc[i] + 2) % 3; gardeM(); gardeRythme(); dessineBeats(); if (C.visuel === 'cercle') Vis.creer(); });
$('play').onclick = () => on ? arreter() : lancer();
let taps = []; const tape = () => { const n = performance.now(); if (taps.length && n - taps.at(-1) > 2200) taps = []; taps = [...taps, n].slice(-6); if (taps.length > 1) tempo(60000 * (taps.length - 1) / (taps.at(-1) - taps[0])); };
$('tap').addEventListener('pointerdown', tape); $('tap').addEventListener('click', e => { if (!e.detail) tape(); });
$('s-main').onclick = () => { if (S?.since) { if (on) arreter(); seancePause(); } else seanceGo(); };
$('s-end').onclick = () => { if (on) arreter(); seancePause(); Feuilles.seance('fin'); };
{ let y = null, v0; const z = $('visuel'); // glisser sur le visuel règle le tempo
  z.onclick = e => { if (!R) return; if (e.target.closest('#t-stop')) Minuteur.arreter(); else Minuteur.pause(); };
  z.onpointerdown = e => { if (R) return; y = e.clientY; v0 = Math.log(M.bpm); z.setPointerCapture(e.pointerId); }; z.onpointerup = z.onpointercancel = () => { y = null; };
  z.onpointermove = e => { if (y === null) return; const h = z.clientHeight * 180 / 336; const d = (e.clientY - y) / h * Math.log(MAX / MIN); if (Math.abs(e.clientY - y) > 3) { const n = Math.round(Math.exp(v0 + d)); if (n !== M.bpm) tempo(n); } }; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') return Lecteur.id ? Lecteur.fermer() : fermer(); if (Lecteur.id) return; if (!$('sheet').hidden || /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) || onglet !== 'jouer') return; if (e.code === 'Space') { e.preventDefault(); $('play').click(); } if (e.key === 'ArrowUp') tempo(M.bpm + 1); if (e.key === 'ArrowDown') tempo(M.bpm - 1); });
for (const t of ['gesturestart', 'contextmenu']) document.addEventListener(t, e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
// Aucun défilement élastique hors des zones prévues
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !e.target.closest('.scroll,#corps,.filtres,#l-pages,input[type=range]')) e.preventDefault(); }, { passive: false });

/* ---------- cycle de vie ---------- */
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { if (S) S.parti = Date.now(); gardeS(); if (LS.get('sale', false)) Sync.bientot(0); return; }
  const loin = S?.since && S.parti ? Date.now() - S.parti : 0;
  if (loin > 15 * 60000 && !on) { const p = loin; toast(`${duree(p / 60000)} hors de l’app comptées.`, 'Ne pas compter', () => { if (S) { S.acc -= p; gardeS(); dessineS(); } }); }
  if (S) delete S.parti; cache = null; dessineS(); verrou = null; eveil(); if (onglet !== 'jouer') Vues[onglet]();
  if (on) { await reveiller(); if (on && (!bus || bus.context !== ctx)) amorcer(); }
  Sync.bientot(300);
});
addEventListener('pagehide', gardeS); addEventListener('online', () => Sync.bientot(500));
theme(); dessineNav(); $('bpm').textContent = M.bpm; $('nom').textContent = nomTempo(); dessineBeats(); Vis.creer(); Vues.jouer();
navigator.storage?.persist?.().catch?.(() => {});
if (!LS.get('vu', false) && !stats().L.length) Feuilles.accueil();
Sync.bientot(300);
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});
// Une nouvelle version s'applique toute seule, sauf si tu es en train de jouer.
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!on && !R && !S?.since && $('sheet').hidden && !Lecteur.id) location.reload(); });
})();
