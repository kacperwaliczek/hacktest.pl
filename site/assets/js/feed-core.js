// Wspólna logika feedu podatności — używana w przeglądarce (feed.js) i w GitHub Actions (scripts/build-feed.mjs).
// Bez zależności od DOM.

export const SEV_RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, UNKNOWN: 0 };

export const URLS = {
  kevJson: 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  nvd: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
  ghsa: 'https://api.github.com/advisories?type=reviewed&per_page=60&sort=published&direction=desc',
  epss: 'https://api.first.org/data/v1/epss?cve=',
};

const clip = (s, n) => {
  s = String(s ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

export const nvdTime = (d) => d.toISOString().replace('Z', '').slice(0, 23);

export function nvdQueries(now = new Date(), { kevDays = 60, critDays = 7 } = {}) {
  const ago = (n) => new Date(now.getTime() - n * 864e5);
  return [
    `${URLS.nvd}?noRejected&kevStartDate=${nvdTime(ago(kevDays))}&kevEndDate=${nvdTime(now)}`,
    `${URLS.nvd}?noRejected&cvssV3Severity=CRITICAL&pubStartDate=${nvdTime(ago(critDays))}&pubEndDate=${nvdTime(now)}`,
    `${URLS.nvd}?noRejected&cvssV4Severity=CRITICAL&pubStartDate=${nvdTime(ago(critDays))}&pubEndDate=${nvdTime(now)}`,
  ];
}

function cvssFromNvd(metrics = {}) {
  const order = [['cvssMetricV40', '4.0'], ['cvssMetricV31', '3.1'], ['cvssMetricV30', '3.0'], ['cvssMetricV2', '2.0']];
  for (const [k, ver] of order) {
    const arr = metrics[k];
    if (!arr || !arr.length) continue;
    const m = arr.find(x => x.type === 'Primary') || arr[0];
    if (m && m.cvssData && m.cvssData.baseScore != null) {
      return { score: +m.cvssData.baseScore, sev: String(m.cvssData.baseSeverity || m.baseSeverity || 'UNKNOWN').toUpperCase(), vector: m.cvssData.vectorString || '', ver };
    }
  }
  return null;
}

export function normNvd(c) {
  const cv = cvssFromNvd(c.metrics);
  const desc = (c.descriptions || []).find(d => d.lang === 'en');
  const cwes = [];
  (c.weaknesses || []).forEach(w => (w.description || []).forEach(d => { if (/^CWE-\d+$/.test(d.value)) cwes.push(d.value); }));
  const it = {
    id: c.id, srcs: ['nvd'], date: c.published || '',
    sev: cv ? cv.sev : 'UNKNOWN', score: cv ? cv.score : null, vector: cv ? cv.vector : '', cvssVer: cv ? cv.ver : '',
    product: '', title: '', desc: clip(desc && desc.value, 600),
    refs: (c.references || []).slice(0, 5).map(r => r.url).filter(Boolean), cwes: [...new Set(cwes)],
  };
  if (c.cisaExploitAdd) {
    it.kev = { added: c.cisaExploitAdd, due: c.cisaActionDue || '', action: clip(c.cisaRequiredAction, 300) };
    it.title = clip(c.cisaVulnerabilityName, 160);
  }
  return it;
}

export function normKev(v) {
  return {
    id: v.cveID, srcs: ['kev'], date: v.dateAdded || '',
    sev: 'UNKNOWN', score: null, vector: '', cvssVer: '',
    product: clip([v.vendorProject, v.product].filter(Boolean).join(' '), 80),
    title: clip(v.vulnerabilityName, 160), desc: clip(v.shortDescription, 600), refs: [], cwes: v.cwes || [],
    kev: { added: v.dateAdded || '', due: v.dueDate || '', action: clip(v.requiredAction, 300), ransomware: v.knownRansomwareCampaignUse === 'Known' },
  };
}

export function normGhsa(a) {
  const c4 = a.cvss_severities && a.cvss_severities.cvss_v4;
  const c3 = (a.cvss_severities && a.cvss_severities.cvss_v3) || a.cvss;
  const cv = (c4 && c4.score) ? { score: +c4.score, vector: c4.vector_string, ver: '4.0' } : (c3 && c3.score) ? { score: +c3.score, vector: c3.vector_string, ver: '3.x' } : null;
  const pkgs = [...new Set((a.vulnerabilities || []).map(v => v.package && v.package.name && `${v.package.ecosystem}: ${v.package.name}`).filter(Boolean))];
  const sev = String(a.severity || 'unknown').toUpperCase().replace('MODERATE', 'MEDIUM');
  const it = {
    id: a.cve_id || a.ghsa_id, ghsa: a.ghsa_id, srcs: ['ghsa'], date: a.published_at || '',
    sev, score: cv ? cv.score : null, vector: cv ? cv.vector || '' : '', cvssVer: cv ? cv.ver : '',
    product: clip(pkgs.slice(0, 2).join(', '), 80), title: clip(a.summary, 160), desc: clip(a.summary, 600),
    refs: (a.references || []).slice(0, 5), cwes: (a.cwes || []).map(c => c.cwe_id), pkgs: pkgs.slice(0, 6),
  };
  if (a.epss && a.epss.percentage != null) { it.epss = +a.epss.percentage; it.epssPct = +a.epss.percentile; }
  return it;
}

export function merge(list) {
  const m = new Map();
  for (const it of list) {
    if (!it || !it.id) continue;
    if (!m.has(it.id)) { m.set(it.id, { ...it, srcs: [...it.srcs] }); continue; }
    const a = m.get(it.id);
    a.srcs = [...new Set([...a.srcs, ...it.srcs])];
    if (a.score == null && it.score != null) Object.assign(a, { score: it.score, sev: it.sev, vector: it.vector, cvssVer: it.cvssVer });
    if (a.sev === 'UNKNOWN' && it.sev !== 'UNKNOWN') a.sev = it.sev;
    for (const f of ['product', 'title', 'ghsa']) if (!a[f] && it[f]) a[f] = it[f];
    if ((!a.desc || a.desc.length < 40) && it.desc) a.desc = it.desc;
    if (it.kev) a.kev = { ...(a.kev || {}), ...Object.fromEntries(Object.entries(it.kev).filter(([, v]) => v !== '' && v != null)) };
    if (a.epss == null && it.epss != null) { a.epss = it.epss; a.epssPct = it.epssPct; }
    a.refs = [...new Set([...(a.refs || []), ...(it.refs || [])])].slice(0, 6);
    a.cwes = [...new Set([...(a.cwes || []), ...(it.cwes || [])])];
    if (it.pkgs) a.pkgs = it.pkgs;
    if (String(it.date) > String(a.date)) a.date = it.date;
  }
  return [...m.values()].sort((x, y) => String(y.date).localeCompare(String(x.date)));
}

export function applyEpss(items, data) {
  const m = new Map((data || []).map(x => [x.cve, x]));
  items.forEach(i => { const e = m.get(i.id); if (e) { i.epss = +e.epss; i.epssPct = +e.percentile; } });
  return m.size;
}
