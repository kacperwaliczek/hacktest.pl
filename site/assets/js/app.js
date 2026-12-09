// hacktest.pl: główny moduł
import { $, $$ } from './util.js';
import { initFeed } from './feed.js';
import { initContent } from './content.js';
import { initContact, openTab } from './contact.js';

async function loadContent() {
  try {
    const r = await fetch('content/content.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn('[hacktest] content.json niedostępny', e);
    return { owner: {}, contact: {}, estimate: { enabled: true }, github: {}, certs: [], writeups: [] };
  }
}

function nav() {
  const btn = $('#nav-toggle'), links = $('#nav-links');
  btn.addEventListener('click', () => {
    const open = links.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
  });
  links.addEventListener('click', e => {
    if (e.target.closest('a')) { links.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
  });

  // podświetlenie aktywnej sekcji
  const map = new Map($$('#nav-links a:not(.btn)').map(a => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      map.forEach(a => a.classList.remove('is-on'));
      const a = map.get(en.target.id); if (a) a.classList.add('is-on');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('main > section[id]').forEach(s => io.observe(s));

  // przyciski otwierające konkretną zakładkę formularza
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-open]');
    if (el) openTab(el.dataset.open);
  });
}

function bindOwner(o = {}) {
  if (o.email) { const a = $('#c-email'); a.href = 'mailto:' + o.email; a.textContent = o.email; }
  if (o.github) { const a = $('#c-github'); a.href = 'https://github.com/' + encodeURIComponent(o.github); a.textContent = o.github; }
  if (o.linkedin && /^https:\/\/(www\.)?linkedin\.com\//.test(o.linkedin)) {
    const a = $('#c-linkedin'); a.href = o.linkedin;
    a.textContent = o.linkedin.replace(/^https:\/\/(www\.)?linkedin\.com\//, '').replace(/\/$/, '');
  }
  $('#year').textContent = new Date().getFullYear();
}

export function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}

function konami() {
  const seq = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
  let i = 0;
  document.addEventListener('keydown', e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    i = k === seq[i] ? i + 1 : (k === seq[0] ? 1 : 0);
    if (i === seq.length) { i = 0; toast('+30 LIVES'); }
  });
}

// Kafelki usług: kliknięcie rozwija pełną listę OWASP Top 10
function tiles() {
  $$('.svc').forEach(card => {
    const btn = $('.svc__more', card);
    const label = btn.firstChild;
    const toggle = () => {
      const open = card.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
      label.textContent = open ? 'Zwiń listę ' : 'Pełna lista Top 10 ';
    };
    card.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      if (window.getSelection && String(window.getSelection()).length) return; // zaznaczanie tekstu
      toggle();
    });
  });
}

async function init() {
  nav(); konami(); tiles();
  const contentP = loadContent();
  initFeed();
  const content = await contentP;
  bindOwner(content.owner);
  initContent(content);
  initContact(content);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
