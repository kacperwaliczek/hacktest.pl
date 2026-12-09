// Formularz kontaktowy + ankieta wyceny.
// Wysyłka przez Web3Forms (darmowe, bez backendu). Bez klucza — fallback: gotowy e-mail w programie pocztowym.
import { $, $$, h } from './util.js?v=3';

const ENDPOINT = 'https://api.web3forms.com/submit';
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const SCOPE = { web: 'Aplikacja webowa', ios: 'Aplikacja iOS', android: 'Aplikacja Android', ai: 'AI / LLM', api: 'API', infra: 'Infrastruktura' };
const TXT = {
  web_size: { S: 'mała', M: 'średnia', L: 'duża', XL: 'bardzo duża' },
  web_roles: { 1: '1 rola', 2: '2–3 role', 5: '4+ ról' },
  mobile_size: { S: 'mała', M: 'średnia', L: 'duża' },
  ai_type: { chatbot: 'chatbot', rag: 'chatbot z RAG', agent: 'agent z narzędziami', multi: 'wiele agentów / MCP' },
  api_endpoints: { S: 'do 25 endpointów', M: '25–75 endpointów', L: '75–200 endpointów', XL: '200+ endpointów' },
  api_docs: { openapi: 'z dokumentacją', partial: 'częściowa dokumentacja', none: 'bez dokumentacji' },
  infra_hosts: { S: 'do 16 hostów', M: '16–64 hosty', L: '64–256 hostów', XL: '256+ hostów' },
};

let cfg = { owner: {}, contact: {}, estimate: { enabled: true } };
let step = 1;
const LAST = 3;

/* ---------------- zakładki ---------------- */
export function openTab(name) {
  $$('#kontakt [role="tab"]').forEach(t => {
    const on = t.dataset.tab === name;
    t.classList.toggle('is-on', on);
    t.setAttribute('aria-selected', String(on));
    $('#form-' + t.dataset.tab).hidden = !on;
  });
}

/* ---------------- dane z formularza ---------------- */
function data(form) {
  const d = {};
  for (const el of form.elements) {
    if (!el.name || el.name === 'botcheck') continue;
    const blk = el.closest('.qblock[data-scope]');
    if (blk && blk.hidden) continue;
    if (el.type === 'checkbox') {
      if (el.name === 'consent') { d.consent = el.checked; continue; }
      (d[el.name] ||= []);
      if (el.checked) d[el.name].push(el.value);
    } else if (el.value.trim()) d[el.name] = el.value.trim();
  }
  for (const k in d) if (Array.isArray(d[k]) && !d[k].length) delete d[k];
  return d;
}

function scopeLines(d) {
  const s = d.scope || [], out = [];
  if (s.includes('web')) out.push(['Aplikacja webowa', `${TXT.web_size[d.web_size] || ''}, ${TXT.web_roles[d.web_roles] || ''}`]);
  const mob = s.filter(x => x === 'ios' || x === 'android').map(x => SCOPE[x].replace('Aplikacja ', ''));
  if (mob.length) out.push(['Mobile: ' + mob.join(' + '), `${TXT.mobile_size[d.mobile_size] || ''}, backend: ${d.mobile_backend || '-'}`]);
  if (s.includes('ai')) out.push(['AI / LLM', TXT.ai_type[d.ai_type] || '']);
  if (s.includes('api')) out.push(['API', `${TXT.api_endpoints[d.api_endpoints] || ''}, ${TXT.api_docs[d.api_docs] || ''}`]);
  if (s.includes('infra')) out.push(['Infrastruktura', `${(d.infra_type || []).join(', ') || '-'}; ${TXT.infra_hosts[d.infra_hosts] || ''}`]);
  return out;
}

/** Orientacyjny nakład pracy w osobodniach (wagi łatwo zmienić). */
export function estimate(d) {
  const s = d.scope || []; let md = 0;
  if (s.includes('web')) md += ({ S: 3, M: 5, L: 8, XL: 12 })[d.web_size] ?? 5, md += (+d.web_roles >= 5 ? 1.5 : 0);
  const mob = s.filter(x => x === 'ios' || x === 'android').length;
  if (mob) { md += mob * (({ S: 3, M: 5, L: 7 })[d.mobile_size] ?? 5); if (d.mobile_backend === 'tak' && !s.includes('api')) md += 3; }
  if (s.includes('ai')) md += ({ chatbot: 3, rag: 4, agent: 5, multi: 7 })[d.ai_type] ?? 4;
  if (s.includes('api')) md += (({ S: 2, M: 4, L: 7, XL: 10 })[d.api_endpoints] ?? 4) + (d.api_docs === 'none' ? 1 : 0);
  if (s.includes('infra')) {
    const k = ({ S: 1, M: 1.5, L: 2.2, XL: 3.2 })[d.infra_hosts] ?? 1.5;
    md += (d.infra_type || ['zewnętrzna']).reduce((a, t) => a + (t === 'zewnętrzna' ? 2 : 3), 0) * k;
  }
  if (!md) return null;
  if (d.approach === 'white-box') md *= 1.2;
  md += 1.5; // raport, omówienie, retest
  const lo = Math.max(2, Math.round(md * 0.85)), hi = Math.max(lo + 1, Math.round(md * 1.2));
  return `${lo}–${hi} dni`;
}

function summary(form) {
  const d = data(form);
  const ul = $('#q-summary'); ul.textContent = '';
  const add = (k, v) => { if (v) ul.append(h('li', null, h('span', null, k), v)); };
  scopeLines(d).forEach(([k, v]) => add(k, v));
  add('Termin', d.timeline);
  add('Podejście', d.approach);
  add('Wymagania', (d.compliance || []).join(', '));
  const est = cfg.estimate && cfg.estimate.enabled !== false ? estimate(d) : null;
  $('#q-estimate').hidden = !est;
  if (est) $('#q-estimate-val').textContent = est;
  d._estimate = est;
  return d;
}

/* ---------------- kreator ---------------- */
function syncScopes(form) {
  const sel = $$('input[name="scope"]:checked', form).map(x => x.value);
  $$('.qblock[data-scope]', form).forEach(b => { b.hidden = !b.dataset.scope.split(' ').some(s => sel.includes(s)); });
}

function show(form, n) {
  step = n;
  $$('.qstep', form).forEach(s => { s.hidden = +s.dataset.step !== n; });
  $$('[data-dot]', form).forEach(p => { const k = +p.dataset.dot; p.classList.toggle('is-on', k === n); p.classList.toggle('is-done', k < n); });
  $('[data-nav="prev"]', form).hidden = n === 1;
  $('[data-nav="next"]', form).hidden = n === LAST;
  $('button[type="submit"]', form).hidden = n !== LAST;
  if (n === LAST) summary(form);
  status(form, '');
  const top = form.closest('.contact__main').getBoundingClientRect().top;
  if (top < 0) form.closest('.contact__main').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function required(scope) {
  let first = null;
  $$('[required]', scope).forEach(el => {
    const bad = el.type === 'checkbox' ? !el.checked : el.type === 'email' ? !EMAIL_RE.test(el.value.trim()) : !el.value.trim();
    el.setAttribute('aria-invalid', String(bad));
    if (bad && !first) first = el;
  });
  if (first) first.focus();
  return !first;
}

function status(form, msg, kind) {
  const s = $('.status', form);
  s.className = 'status' + (kind ? ' is-' + kind : '');
  s.textContent = '';
  if (msg instanceof Node) s.append(msg); else s.textContent = msg || '';
}

/* ---------------- wysyłka ---------------- */
function bodyText(kind, d) {
  if (kind === 'message') return `${d.message || ''}\n\n${d.name}${d.company ? ', ' + d.company : ''}\n${d.email}`;
  const lines = ['ZAPYTANIE O WYCENĘ TESTÓW', ''];
  scopeLines(d).forEach(([k, v]) => lines.push(`• ${k}: ${v}`));
  lines.push('', `Termin: ${d.timeline || '-'}`, `Podejście: ${d.approach || '-'}`);
  if (d.compliance) lines.push(`Wymagania: ${d.compliance.join(', ')}`);
  if (d._estimate) lines.push(`Szacunek automatyczny: ${d._estimate}`);
  lines.push('', `Osoba: ${d.name}`, `Firma: ${d.company || '-'}`, `E-mail: ${d.email}`, `Telefon: ${d.phone || '-'}`);
  if (d.notes) lines.push('', 'Uwagi:', d.notes);
  return lines.join('\n');
}

function mailto(kind, d) {
  const to = cfg.owner.email || 'k.waliczek@hacktest.pl';
  const subject = kind === 'quote' ? `Wycena testów: ${d.company || d.name}` : `Wiadomość ze strony od ${d.name}`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText(kind, d).slice(0, 1800))}`;
}

async function submit(form) {
  const kind = form.dataset.kind;
  if (!required(kind === 'quote' ? $('.qstep[data-step="3"]', form) : form)) { status(form, 'Uzupełnij pola oznaczone gwiazdką.', 'err'); return; }
  if ($('input[name="botcheck"]', form).value) { status(form, 'Wysłano. Dzięki!', 'ok'); return; } // bot
  const d = kind === 'quote' ? summary(form) : data(form);
  const key = (cfg.contact && cfg.contact.web3formsKey || '').trim();

  if (!key) { // tryb bez usługi formularzy
    location.href = mailto(kind, d);
    status(form, h('span', null, 'Otworzyłem Twój program pocztowy z gotową wiadomością. Jeśli się nie otworzył, napisz na ', h('a', { href: 'mailto:' + (cfg.owner.email || '') }, cfg.owner.email || ''), '.'), 'ok');
    return;
  }

  const btn = $('button[type="submit"]', form);
  btn.disabled = true; status(form, 'Wysyłanie…');
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: key,
        subject: kind === 'quote' ? `[hacktest.pl] Wycena: ${d.company || d.name}` : `[hacktest.pl] Wiadomość od ${d.name}`,
        from_name: 'hacktest.pl',
        name: d.name, email: d.email,
        wiadomosc: bodyText(kind, d),
        botcheck: '',
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.success) throw new Error(j.message || 'HTTP ' + r.status);
    status(form, kind === 'quote' ? '✓ Zapytanie wysłane! Odezwę się z wyceną.' : '✓ Wiadomość wysłana! Odpowiem najszybciej, jak się da.', 'ok');
    form.reset();
    if (kind === 'quote') { syncScopes(form); setTimeout(() => show(form, 1), 5000); }
  } catch (e) {
    status(form, h('span', null, 'Nie udało się wysłać (', e.message, '). ', h('a', { href: mailto(kind, d) }, 'Wyślij przez e-mail'), '.'), 'err');
  } finally { btn.disabled = false; }
}

/* ---------------- init ---------------- */
export function initContact(content) {
  cfg = { ...cfg, ...content };
  $$('#kontakt [role="tab"]').forEach((t, i, all) => {
    t.addEventListener('click', () => openTab(t.dataset.tab));
    t.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = all[(i + 1) % all.length]; n.focus(); openTab(n.dataset.tab);
    });
  });

  const msg = $('#form-msg');
  msg.addEventListener('submit', e => { e.preventDefault(); submit(msg); });

  const q = $('#form-quote');
  q.addEventListener('submit', e => { e.preventDefault(); if (step === LAST) submit(q); });
  q.addEventListener('change', e => { if (e.target.name === 'scope') syncScopes(q); if (step === LAST) summary(q); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && step < LAST) { e.preventDefault(); $('[data-nav="next"]', q).click(); } });
  $('[data-nav="next"]', q).addEventListener('click', () => {
    if (step === 1 && !$$('input[name="scope"]:checked', q).length) { status(q, 'Wybierz przynajmniej jedną rzecz do przetestowania.', 'err'); return; }
    syncScopes(q); show(q, Math.min(LAST, step + 1));
  });
  $('[data-nav="prev"]', q).addEventListener('click', () => show(q, Math.max(1, step - 1)));
  $$('#kontakt input, #kontakt textarea').forEach(el => el.addEventListener('input', () => el.removeAttribute('aria-invalid')));
  $$('#kontakt input[type="checkbox"]').forEach(el => el.addEventListener('change', () => el.removeAttribute('aria-invalid')));
}
