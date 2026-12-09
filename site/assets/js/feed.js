// Sekcja "Świeże podatności".
// 1) data/feed.json — budowany automatycznie co 3 h przez GitHub Actions (CISA KEV + NVD + GitHub + EPSS)
// 2) jeśli plik jest starszy niż 12 h lub go brak — dane pobierane na żywo z NVD i GitHub (zawsze aktualne)
import { $, $$, h, safeHref } from './util.js?v=4';
import { merge, normNvd, normGhsa, nvdQueries, applyEpss, URLS } from './feed-core.js?v=4';

const STALE_MS = 12 * 3600 * 1000;
const PAGE = 6;
const SEV_PL = { CRITICAL: 'KRYT.', HIGH: 'WYSOKA', MEDIUM: 'ŚREDNIA', LOW: 'NISKA', UNKNOWN: '' };
const st = { items: [], filter: 'kev', shown: PAGE, open: new Set(), generated: null, live: false };

async function getJson(url, timeout = 15000, headers) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function liveFetch() {
  const jobs = [
    getJson(URLS.ghsa, 15000, { Accept: 'application/vnd.github+json' }).then(l => l.map(normGhsa)),
    ...nvdQueries().map(u => getJson(u, 20000).then(d => (d.vulnerabilities || []).map(v => normNvd(v.cve)))),
  ];
  const res = await Promise.allSettled(jobs);
  const items = merge(res.flatMap(r => r.status === 'fulfilled' ? r.value : []));
  try {
    const ids = items.map(i => i.id).filter(id => id.startsWith('CVE-')).slice(0, 100);
    if (ids.length) applyEpss(items, (await getJson(URLS.epss + ids.join(','), 10000)).data);
  } catch { /* EPSS opcjonalne */ }
  return items;
}

async function load() {
  let base = null;
  try { base = await getJson('data/feed.json?t=' + Math.floor(Date.now() / 600000), 8000); } catch { /* brak pliku */ }
  const fresh = base && base.generated && (Date.now() - new Date(base.generated).getTime()) < STALE_MS && base.items && base.items.length;
  if (fresh) { st.items = base.items; st.generated = base.generated; return; }
  if (base && base.items && base.items.length) { st.items = base.items; st.generated = base.generated; render(); }
  try {
    const live = await liveFetch();
    if (live.length) { st.items = merge([...(base && base.items || []), ...live]); st.generated = new Date().toISOString(); st.live = true; }
  } catch (e) { console.warn('[cve] live fetch', e); }
}

/* ---------------- render ---------------- */
const fmtDate = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' }); };
const ago = (s) => {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (!isFinite(m)) return '';
  if (m < 2) return 'przed chwilą';
  if (m < 60) return m + ' min temu';
  if (m < 60 * 24) return Math.round(m / 60) + ' godz. temu';
  return Math.round(m / 1440) + ' dni temu';
};

function list() {
  const it = st.items;
  if (st.filter === 'kev') return it.filter(i => i.kev).sort((a, b) => String(b.kev.added).localeCompare(String(a.kev.added)));
  if (st.filter === 'crit') return it.filter(i => i.sev === 'CRITICAL');
  return it;
}

function row(i) {
  const open = st.open.has(i.id);
  const sev = i.sev in SEV_PL ? i.sev : 'UNKNOWN';
  const li = h('li', { class: 'ci' + (open ? ' is-open' : '') });
  const badges = h('span', { class: 'badges' });
  if (i.kev && st.filter !== 'kev') badges.append(h('span', { class: 'badge badge--kev', title: 'Aktywnie wykorzystywana (CISA KEV)' }, 'W ATAKACH'));
  if (i.kev && i.kev.ransomware) badges.append(h('span', { class: 'badge badge--rw', title: 'Wykorzystywana przez grupy ransomware' }, 'RANSOMWARE'));
  if (i.epssPct >= 0.95) badges.append(h('span', { class: 'badge badge--epss', title: `EPSS ${(i.epss * 100).toFixed(1)}%` }, 'EPSS'));

  const btn = h('button', { class: 'ci__row', type: 'button', 'aria-expanded': String(open) },
    h('span', { class: 'ci__sev sev--' + (sev === 'UNKNOWN' && i.kev ? 'CRITICAL' : sev) },
      i.score != null ? Number(i.score).toFixed(1) : (i.kev ? '!' : '?'),
      h('small', null, SEV_PL[sev] || (i.kev ? 'EXPL.' : 'N/D'))),
    h('span', { class: 'ci__main' },
      h('span', { class: 'ci__top' }, h('span', { class: 'ci__id' }, i.id), i.product ? h('span', { class: 'ci__prod' }, i.product) : null),
      h('span', { class: 'ci__title' }, i.title || i.desc || '')),
    h('span', { class: 'ci__side' }, badges, h('span', { class: 'ci__date' }, fmtDate(i.kev ? i.kev.added : i.date))));
  btn.addEventListener('click', () => { open ? st.open.delete(i.id) : st.open.add(i.id); li.replaceWith(row(i)); });
  li.append(btn);

  if (open) {
    const d = h('div', { class: 'ci__detail' });
    if (i.desc) d.append(h('p', null, i.desc));
    const facts = [];
    if (i.score != null) facts.push(['CVSS ' + (i.cvssVer || ''), `${Number(i.score).toFixed(1)} ${i.vector || ''}`]);
    if (i.epss != null) facts.push(['EPSS', `${(i.epss * 100).toFixed(1)}% szans na wykorzystanie w 30 dni`]);
    if (i.kev && i.kev.due) facts.push(['Termin CISA', i.kev.due]);
    if (i.pkgs && i.pkgs.length) facts.push(['Pakiety', i.pkgs.join(', ')]);
    facts.forEach(([k, v]) => d.append(h('p', null, h('b', null, k + ': '), v)));
    const links = h('p', { class: 'ci__links' });
    const add = (u, t) => { const s = safeHref(u); if (s) links.append(h('a', { href: s, target: '_blank', rel: 'noopener noreferrer' }, t + ' ↗')); };
    if (i.id.startsWith('CVE-')) add('https://nvd.nist.gov/vuln/detail/' + i.id, 'NVD');
    if (i.ghsa) add('https://github.com/advisories/' + i.ghsa, 'GitHub Advisory');
    if (i.kev) add('https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=' + encodeURIComponent(i.id), 'CISA KEV');
    (i.refs || []).slice(0, 2).forEach((u, n) => add(u, 'Źródło ' + (n + 1)));
    d.append(links);
    li.append(d);
  }
  return li;
}

function render() {
  const ul = $('#cve-list'); ul.textContent = '';
  const rows = list();
  if (!st.items.length) ul.append(h('li', { class: 'cve__empty' }, 'Nie udało się teraz pobrać danych. Spróbuj odświeżyć stronę za chwilę.'));
  else if (!rows.length) ul.append(h('li', { class: 'cve__empty' }, 'Brak pozycji w tej kategorii.'));
  else rows.slice(0, st.shown).forEach(i => ul.append(row(i)));
  const more = $('#cve-more');
  more.hidden = rows.length <= st.shown;
  more.textContent = `Pokaż więcej (${Math.max(0, rows.length - st.shown)})`;
  $('#cve-meta').textContent = st.generated ? `Aktualizacja: ${ago(st.generated)}` : '';
}

export async function initFeed() {
  $$('#cve .seg__btn').forEach(b => b.addEventListener('click', () => {
    st.filter = b.dataset.f; st.shown = PAGE;
    $$('#cve .seg__btn').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', String(on)); });
    render();
  }));
  $('#cve-more').addEventListener('click', () => { st.shown += PAGE; render(); });
  await load();
  // gdy brak danych KEV (np. tylko GitHub zadziałał) — pokaż od razu "Krytyczne"
  if (!st.items.some(i => i.kev)) { st.filter = st.items.some(i => i.sev === 'CRITICAL') ? 'crit' : 'all'; $$('#cve .seg__btn').forEach(x => { const on = x.dataset.f === st.filter; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', String(on)); }); }
  render();
  setInterval(() => { if (st.generated) $('#cve-meta').textContent = `Aktualizacja: ${ago(st.generated)}`; }, 60000);
}
