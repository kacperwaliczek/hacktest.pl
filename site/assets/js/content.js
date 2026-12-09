// Certyfikaty, narzędzia (GitHub) i writeupy CTF. Sekcja pojawia się tylko, gdy ma treść.
import { $, h, safeHref } from './util.js?v=4';

function reveal(key, id) {
  $('#' + id).hidden = false;
  const a = document.querySelector(`[data-optional="${key}"]`); if (a) a.hidden = false;
}

/* ---------- certyfikaty ---------- */
function certs(list = []) {
  if (!list.length) return;
  const box = $('#certs');
  list.forEach(c => {
    const href = safeHref(c.url);
    const inner = [
      h('img', { src: 'assets/img/ico-trophy.svg', alt: '', width: 40, height: 40 }),
      h('span', { class: 'cert__code' }, c.code || ''),
      h('span', { class: 'cert__name' }, c.name || ''),
      h('span', { class: 'cert__meta' }, [c.issuer, c.year].filter(Boolean).join(' · ')),
    ];
    const cls = 'card px cert' + (c.status === 'progress' ? ' cert--wip' : '');
    box.append(href ? h('a', { class: cls, href, target: '_blank', rel: 'noopener' }, inner) : h('div', { class: cls }, inner));
  });
  reveal('certs', 'certyfikaty');
}

/* ---------- narzędzia z GitHuba ---------- */
async function tools(c) {
  const gh = c.github || {}, user = c.owner && c.owner.github;
  const manual = (c.tools || []);
  let repos = [];
  if (gh.auto && user) {
    try {
      const r = await fetch(`https://api.github.com/users/${encodeURIComponent(user)}/repos?per_page=100&sort=pushed&type=owner`, { headers: { Accept: 'application/vnd.github+json' } });
      if (r.ok) {
        const topics = (gh.topics || []).map(t => t.toLowerCase());
        const excl = (gh.exclude || []).map(x => x.toLowerCase());
        repos = (await r.json())
          .filter(x => !x.fork && !x.archived && !x.private && !excl.includes(x.name.toLowerCase()))
          .filter(x => !topics.length || (x.topics || []).some(t => topics.includes(t.toLowerCase())))
          .sort((a, b) => (b.stargazers_count - a.stargazers_count) || String(b.pushed_at).localeCompare(String(a.pushed_at)))
          .map(x => ({ name: x.name, url: x.html_url, desc: x.description, lang: x.language, stars: x.stargazers_count }));
      }
    } catch { /* GitHub niedostępny — pokaż tylko ręczne */ }
  }
  const all = [...manual, ...repos.filter(r => !manual.some(m => m.name === r.name))].slice(0, gh.max || 6);
  if (!all.length) return;
  const box = $('#tools');
  all.forEach(t => {
    const url = safeHref(t.url);
    box.append(h('article', { class: 'card px tool' },
      h('h3', { class: 'tool__h' }, h('img', { src: 'assets/img/ico-tool.svg', alt: '', width: 28, height: 28 }),
        url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, t.name) : t.name),
      h('p', null, t.desc || 'Bez opisu.'),
      h('p', { class: 'tool__meta' }, t.lang ? h('span', null, '◆ ' + t.lang) : null, t.stars != null ? h('span', null, '★ ' + t.stars) : null)));
  });
  reveal('tools', 'narzedzia');
}

/* ---------- writeupy ---------- */
function writeups(list = []) {
  if (!list.length) return;
  const box = $('#ctf-list');
  [...list].sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(w => {
    const btn = h('button', { class: 'ctf__row', type: 'button' },
      h('img', { src: 'assets/img/ico-flag.svg', alt: '', width: 32, height: 32 }),
      h('span', null, h('span', { class: 'ctf__t' }, w.title || ''), h('br'), h('span', { class: 'ctf__ev' }, [w.event, w.platform].filter(Boolean).join(' · '))),
      h('span', { class: 'ctf__cat' }, w.category || 'misc'),
      h('span', { class: 'ctf__date' }, w.date || ''));
    btn.addEventListener('click', () => openWriteup(w));
    box.append(btn);
  });
  reveal('ctf', 'ctf');
}

async function openWriteup(w) {
  if (!w.file) { const u = safeHref(w.url); if (u) window.open(u, '_blank', 'noopener'); return; }
  const dlg = $('#reader'), body = $('#reader-body');
  $('#reader-title').textContent = w.title || 'Writeup';
  body.textContent = 'Ładowanie…';
  dlg.showModal();
  try {
    if (!/^content\/writeups\/[\w\-.]+\.md$/.test(w.file)) throw new Error('niedozwolona ścieżka');
    const r = await fetch(w.file, { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const art = h('article', { class: 'md' });
    art.innerHTML = renderMarkdown(await r.text()); // wejście jest w całości escapowane w renderMarkdown
    body.textContent = ''; body.append(art); body.scrollTop = 0;
  } catch (e) { body.textContent = 'Nie udało się wczytać writeupu (' + e.message + ').'; }
}

/* ---------- mały, bezpieczny Markdown ---------- */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const okUrl = u => (/^https?:\/\//i.test(u.replace(/&amp;/g, '&')) || /^[\w\-./#?=%;&]+$/.test(u)) && !/^\s*(javascript|data|vbscript):/i.test(u) ? u : '';
function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => okUrl(u) ? `<img src="${u}" alt="${a}" loading="lazy">` : a);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => okUrl(u) ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>` : t);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}
export function renderMarkdown(src) {
  const L = esc(src.replace(/\r\n?/g, '\n')).split('\n'), out = [];
  for (let i = 0; i < L.length;) {
    const l = L[i];
    if (/^```/.test(l)) { const b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out.push(`<pre><code>${b.join('\n')}</code></pre>`); continue; }
    const hd = l.match(/^(#{1,4})\s+(.*)$/); if (hd) { const n = Math.min(hd[1].length, 3); out.push(`<h${n}>${inline(hd[2])}</h${n}>`); i++; continue; }
    if (/^&gt;\s?/.test(l)) { const b = []; while (i < L.length && /^&gt;\s?/.test(L[i])) b.push(L[i++].replace(/^&gt;\s?/, '')); out.push(`<blockquote>${inline(b.join('<br>'))}</blockquote>`); continue; }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const ord = /^\s*\d+\./.test(l), b = []; while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) b.push(`<li>${inline(L[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''))}</li>`); out.push(ord ? `<ol>${b.join('')}</ol>` : `<ul>${b.join('')}</ul>`); continue; }
    if (/^\|.*\|\s*$/.test(l)) { const rows = []; while (i < L.length && /^\|.*\|\s*$/.test(L[i])) rows.push(L[i++]); const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()); out.push('<table>' + rows.filter(r => !/^\|[\s:|-]+\|$/.test(r.trim())).map((r, n) => '<tr>' + cells(r).map(c => n ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('') + '</tr>').join('') + '</table>'); continue; }
    if (!l.trim()) { i++; continue; }
    const b = []; while (i < L.length && L[i].trim() && !/^(#{1,4}\s|```|&gt;|\s*([-*]|\d+\.)\s|\|)/.test(L[i])) b.push(L[i++]);
    if (!b.length) b.push(L[i++]);
    out.push(`<p>${inline(b.join(' '))}</p>`);
  }
  return out.join('\n');
}

export function initContent(c) {
  certs(c.certs);
  writeups(c.writeups);
  tools(c);
  const dlg = $('#reader');
  $('#reader-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
}
