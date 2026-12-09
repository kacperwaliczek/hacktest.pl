// helpers
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

export const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bezpieczny dostęp do storage (może rzucać w trybie prywatnym / iframe). */
export const store = {
  get(k, type = 'local') { try { return (type === 'session' ? sessionStorage : localStorage).getItem(k); } catch { return null; } },
  set(k, v, type = 'local') { try { (type === 'session' ? sessionStorage : localStorage).setItem(k, v); } catch { /* noop */ } },
};

export const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

/** Tworzenie elementów bez innerHTML: h('a', {href, class}, 'tekst', child) */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

/** Tylko http(s) albo ścieżki względne. */
export function safeHref(u) {
  if (!u) return '';
  try {
    const x = new URL(u, location.href);
    return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : '';
  } catch { return ''; }
}

export const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return String(iso).slice(0, 10);
  return d.toISOString().slice(0, 10);
};

export const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!isFinite(s)) return '';
  if (s < 60) return 'przed chwilą';
  if (s < 3600) return Math.round(s / 60) + ' min temu';
  if (s < 86400) return Math.round(s / 3600) + ' h temu';
  return Math.round(s / 86400) + ' d temu';
};
