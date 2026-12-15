const root = document.documentElement;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const t = (tr, en) => (root.lang === 'en' ? en : tr);

// Destekleyen tarayıcılarda değişikliği yumuşak geçişle yapar.
function withTransition(change) {
  if (document.startViewTransition && !calm) document.startViewTransition(change);
  else change();
}

/* Dil */
const ATTRS = ['aria-label', 'href'];
const trTitle = document.title;

// Türkçe metinleri sakla ki İngilizceden geri dönülebilsin.
$$('[data-en]').forEach((el) => { el.dataset.tr = el.innerHTML; });
ATTRS.forEach((attr) => $$(`[data-en-${attr}]`).forEach((el) => {
  el.setAttribute(`data-tr-${attr}`, el.getAttribute(attr));
}));

function setLang(lang) {
  root.lang = lang;
  $$('[data-en]').forEach((el) => { el.innerHTML = el.dataset[lang]; });
  ATTRS.forEach((attr) => $$(`[data-en-${attr}]`).forEach((el) => {
    el.setAttribute(attr, el.getAttribute(`data-${lang}-${attr}`));
  }));
  document.title = t(trTitle, document.body.dataset.titleEn);
  const status = $('.form-status');
  if (status) status.textContent = '';
  updateLedButton();
}

/* Devre kartındaki LED: Mors alfabesiyle DENIZ */
const board = $('.board');
const ledButton = $('[data-action="led"]');
const MORSE = ['-..', '.', '-.', '..', '--..'];
const UNIT = 240; // ms
let ledOn = !calm;
let ledTimer;

// [yanık mı, kaç birim] adımları
const ledSteps = MORSE.flatMap((letter) => [
  ...[...letter].flatMap((sign) => [[true, sign === '-' ? 3 : 1], [false, 1]]),
  [false, 2],
]).concat([[false, 4]]);

function runLed(i = 0) {
  const [lit, units] = ledSteps[i];
  board.classList.toggle('lit', lit);
  ledTimer = setTimeout(runLed, units * UNIT, (i + 1) % ledSteps.length);
}

function updateLedButton() {
  if (!ledButton) return;
  ledButton.textContent = ledOn ? t('Kapat', 'Turn off') : t('Aç', 'Turn on');
}

if (board) {
  ledButton.removeAttribute('aria-pressed');
  ledButton.addEventListener('click', () => {
    ledOn = !ledOn;
    clearTimeout(ledTimer);
    board.classList.remove('lit');
    if (ledOn) runLed();
    updateLedButton();
  });
  if (ledOn) runLed();
}

/* Üst menüdeki düğmeler */
$('[data-action="theme"]').addEventListener('click', () => withTransition(() => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  store.set('theme', root.dataset.theme);
}));

$('[data-action="lang"]').addEventListener('click', () => withTransition(() => {
  setLang(t('en', 'tr'));
  store.set('lang', root.lang);
}));

setLang(store.get('lang') === 'en' ? 'en' : 'tr');

const menu = $('#menu');
const menuButton = $('[data-action="menu"]');
if (menu) {
  const toggleMenu = (open) => {
    menu.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', open);
  };
  menuButton.addEventListener('click', () => toggleMenu(!menu.classList.contains('open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) toggleMenu(false); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.site-header')) toggleMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { toggleMenu(false); menuButton.focus(); }
  });

  // Ekranın ortasındaki bölümü menüde işaretle.
  const spy = new IntersectionObserver((entries) => entries.forEach((entry) => {
    const link = menu.querySelector(`a[href="#${entry.target.id}"]`);
    if (!link) return;
    if (entry.isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }), { rootMargin: '-45% 0px -54% 0px' });
  $$('main > section').forEach((section) => spy.observe(section));
}

/* Kaydırınca beliren bölümler */
const revealer = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('seen');
  revealer.unobserve(entry.target);
}), { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach((el) => revealer.observe(el));

/* İletişim formu */
const form = $('#contact-form');
if (form) form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = $('.form-status');
  const button = form.querySelector('button');
  const data = new FormData(form);

  if (!CONFIG.formEndpoint) {
    const subject = t('Siteden mesaj: ', 'Message from your site: ') + data.get('name');
    const body = `${data.get('message')}\n\n${data.get('name')}\n${data.get('email')}`;
    location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    status.textContent = t(
      `Mesajın e-posta uygulamanda hazırlandı, oradan gönder. Uygulama açılmadıysa ${CONFIG.email} adresine yazabilirsin.`,
      `Your message is ready in your email app, send it from there. If no app opened, write to ${CONFIG.email}.`);
    return;
  }

  button.disabled = true;
  status.textContent = t('Gönderiliyor…', 'Sending…');
  try {
    const response = await fetch(CONFIG.formEndpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(response.status);
    form.reset();
    status.textContent = t('Mesajın gönderildi, teşekkürler.', 'Your message was sent, thank you.');
  } catch {
    status.textContent = t(
      `Mesaj gönderilemedi. Tekrar dene veya ${CONFIG.email} adresine yaz.`,
      `The message could not be sent. Try again or write to ${CONFIG.email}.`);
  } finally {
    button.disabled = false;
  }
});

/* Ziyaretçi sayacı: her tarayıcı bir kez sayılır. Bilgisayarındaki denemeler ayrı sayaca gider. */
async function showVisits() {
  const box = $('#visits');
  if (!box) return;
  const local = ['', 'localhost', '127.0.0.1'].includes(location.hostname);
  const action = store.get('counted') ? 'get' : 'hit';
  try {
    const response = await fetch(`${CONFIG.counterUrl}/${action}/${CONFIG.counterNamespace}/${local ? 'test' : 'site'}`);
    if (!response.ok) return;
    const { value } = await response.json();
    store.set('counted', '1');
    box.querySelector('strong').textContent = value.toLocaleString('tr-TR');
    box.hidden = false;
  } catch { /* servis kapalıysa sayaç gizli kalır */ }
}
showVisits();

const year = $('#year');
if (year) year.textContent = new Date().getFullYear();
