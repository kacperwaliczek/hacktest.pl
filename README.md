# hacktest.pl

Strona-wizytówka Kacpra Waliczka. Hosting na **GitHub Pages**: za darmo, z HTTPS. Baza podatności odświeża się sama co 3 godziny przez **GitHub Actions** (też za darmo).

```
site/                 ← to, co trafia na stronę
  index.html
  content/content.json  ← TU edytujesz swoje dane, certyfikaty, writeupy
  content/writeups/     ← writeupy CTF w Markdown (_szablon.md na start)
  data/feed.json        ← baza CVE (generowana automatycznie, nie edytuj)
  assets/               ← style, skrypty, fonty, grafiki
scripts/build-feed.mjs  ← pobiera CVE z CISA KEV, NVD, GitHub, EPSS
.github/workflows/deploy.yml ← publikacja + odświeżanie co 3 h
```

---

## Uruchomienie (jednorazowo, ok. 15 minut)

### 1. Repozytorium na GitHubie
1. Na koncie **kacperwaliczek** utwórz **publiczne** repozytorium, np. `hacktest.pl`.
2. Wgraj do niego całą zawartość tego folderu (razem z ukrytym `.github`). Najprościej:
   ```bash
   cd hacktest.pl
   git init && git add -A && git commit -m "hacktest.pl"
   git branch -M main
   git remote add origin https://github.com/kacperwaliczek/hacktest.pl.git
   git push -u origin main
   ```
3. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. **Actions** → workflow `deploy` → **Run workflow** (pierwsze uruchomienie). Po ok. minucie strona działa pod `https://kacperwaliczek.github.io/hacktest.pl/`.

### 2. Domena hacktest.pl (OVH)
1. GitHub: **Settings → Pages → Custom domain** → wpisz `hacktest.pl` → Save.
   *(Zalecane: najpierw zweryfikuj domenę w Settings profilu → Pages → Add a domain. To chroni przed przejęciem domeny.)*
2. OVH: **Web Cloud → Domeny → hacktest.pl → Strefa DNS**:
   - usuń istniejące rekordy **A** (i AAAA) dla `hacktest.pl` i `www`, które wskazują na OVH,
   - dodaj 4 rekordy **A** dla `hacktest.pl` (pole subdomeny puste):
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - dodaj rekord **CNAME**: subdomena `www` → `kacperwaliczek.github.io.`
   - **Nie ruszaj rekordów MX, SPF ani DKIM**, bo od nich zależy działanie poczty k.waliczek@hacktest.pl.
3. Po propagacji DNS (zwykle do godziny, max 24 h) zaznacz w GitHub Pages **Enforce HTTPS**.

### 3. Formularz kontaktowy (Web3Forms, darmowe)
1. Wejdź na https://web3forms.com, wpisz `k.waliczek@hacktest.pl` i odbierz **Access Key** z maila.
2. Wklej go do `site/content/content.json` → `contact.web3formsKey`, zrób commit i push.

Bez klucza formularz też działa: otwiera program pocztowy z gotową, wypełnioną wiadomością.
Klucz Web3Forms jest publiczny z założenia (służy tylko do wysyłania maili na Twój adres), więc może leżeć w repozytorium.

### 4. (Opcjonalnie) klucz NVD
Bez klucza NVD wszystko działa. Z kluczem pobieranie jest szybsze i mniej podatne na limity.
Darmowy klucz: https://nvd.nist.gov/developers/request-an-api-key → GitHub: **Settings → Secrets and variables → Actions → New secret** `NVD_API_KEY`.

---

## Czy CVE aktualizują się same? Tak.
- **Co 3 godziny** GitHub Actions pobiera świeże dane (CISA KEV, NVD, GitHub Advisory, EPSS) i publikuje stronę na nowo.
- Krok „keepalive” w workflow pilnuje, żeby GitHub nie wyłączył harmonogramu po 60 dniach bez commitów.
- **Zabezpieczenie:** jeśli plik z danymi jest starszy niż 12 godzin, przeglądarka odwiedzającego sama pobiera aktualne dane z NVD i GitHub.

## Edycja treści: `site/content/content.json`

Puste listy `certs` i `writeups` = sekcja jest **ukryta** (razem z linkiem w menu). Dodajesz wpis i sekcja się pojawia.

```json
"certs": [
  { "code": "OSCP", "name": "OffSec Certified Professional", "issuer": "OffSec", "year": "2025", "url": "https://link-do-weryfikacji" },
  { "code": "OSWE", "name": "OffSec Web Expert", "issuer": "OffSec", "year": "2026", "status": "progress" }
],
"writeups": [
  { "date": "2026-11-15", "event": "Nazwa CTF", "platform": "CTFtime", "title": "Nazwa zadania",
    "category": "web", "file": "content/writeups/nazwa-zadania.md" },
  { "date": "2026-10-01", "event": "HTB", "title": "Maszyna X", "category": "infra", "url": "https://link-do-zewnetrznego-writeupu" }
]
```

- **Narzędzia** pobierają się automatycznie z Twojego GitHuba (`kacperwaliczek`): publiczne repozytoria bez forków, najpierw te z największą liczbą gwiazdek.
  Żeby pokazywać tylko wybrane, dodaj im topic (np. `pentest`) i wpisz `"topics": ["pentest"]`. Repozytoria do pominięcia wpisz w `exclude`.
- **Writeup**: skopiuj `content/writeups/_szablon.md`, napisz w Markdown, dodaj wpis do `writeups`.
- **Teksty usług** są w `site/index.html`, w sekcji `#uslugi`.
- Szacunek osobodni w ankiecie wyłączysz przez `"estimate": { "enabled": false }`. Wagi są w `site/assets/js/contact.js` → `estimate()`.

Po każdej zmianie: commit + push, a strona aktualizuje się po ok. minucie.

## Podgląd lokalny
```bash
cd site && python3 -m http.server 8000   # http://localhost:8000
```

## Bezpieczeństwo i prywatność
- CSP bez `unsafe-inline`; dane z zewnątrz (CVE, GitHub) wstawiane bez `innerHTML`; Markdown escapowany przed renderowaniem.
- Brak ciasteczek, analityki i Google Fonts (fonty lokalne, licencja OFL).
- Honeypot w formularzu; Web3Forms ma własną ochronę antyspamową.
- `/.well-known/security.txt` z adresem do zgłaszania podatności.
