/* ================================================================
   TeaKadai – GravityNull  |  script.js  (UI polish, Dec 2026)
   ================================================================ */

/* ---------- Service Worker Registration ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/offline.js')
      .then(reg => {
        reg.onupdatefound = () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.onstatechange = function () {
            if (this.state === 'installed' && navigator.serviceWorker.controller) {
              // New SW available – send skip-waiting message
              sw.postMessage({ type: 'SKIP_WAITING' });
            }
          };
        };
      })
      .catch(err => console.warn('[SW] registration failed:', err));
  });
}

/* ---------- Dark Mode Toggle ---------- */
const DARK_KEY = 'tk-theme';

function applyTheme(dark) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const btn  = document.getElementById('ptBtn');
  const icon = document.getElementById('darkModeIcon');
  if (btn)  btn.setAttribute('aria-pressed', String(dark));
  if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#7f0000' : '#d32f2f');
}

function toggleDarkMode() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const next = !isDark;
  applyTheme(next);
  try { localStorage.setItem(DARK_KEY, next ? 'dark' : 'light'); } catch (_) {}
}

// Restore saved preference (or honour OS preference)
(function () {
  let saved;
  try { saved = localStorage.getItem(DARK_KEY); } catch (_) {}
  if (saved) {
    applyTheme(saved === 'dark');
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    applyTheme(true);
  }
})();

// Sync the toggle icon once the DOM exists (theme may already be set by an inline head script)
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark');
});

/* ---------- PWA Install Prompt ---------- */
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  showInstallButton();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  const btn = document.querySelector('#pwa-install');
  if (btn) btn.style.display = 'none';
});

function showInstallButton() {
  const btn = document.querySelector('#pwa-install');
  if (!btn || !deferredPrompt) return;
  btn.style.display = 'inline-flex';
  btn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    btn.style.display = 'none';
  }, { once: true });
}

/* ---------- Scroll: progress bar + back-to-top visibility ---------- */
let scrollTicking = false;
window.addEventListener('scroll', () => {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(() => { onScroll(); scrollTicking = false; });
}, { passive: true });

function onScroll() {
  const winScroll = document.body.scrollTop || document.documentElement.scrollTop;
  const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
  const bar = document.getElementById('myBar');
  if (bar) bar.style.width = height > 0 ? ((winScroll / height) * 100) + '%' : '0%';

  // Back-to-top button only appears once scrolled; a Home link (inside <a>) stays visible
  const topBtn = document.getElementById('myBtn');
  if (topBtn && !topBtn.closest('a')) topBtn.style.display = winScroll > 200 ? 'flex' : 'none';
}
document.addEventListener('DOMContentLoaded', onScroll);

/* ---------- Scroll to top ---------- */
function topFunction() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Snackbar / Toast ---------- */
function showSnackbar() {
  var x = document.getElementById("snackbar");
  if (!x) return;
  x.className = "show";
  setTimeout(function(){ x.className = x.className.replace("show", ""); }, 1000);
}

/* ---------- Tab Navigation ---------- */
function setActiveTab(elmnt, color) {
  const links = document.getElementsByClassName('tablink');
  for (let i = 0; i < links.length; i++) {
    links[i].classList.remove('active');
    links[i].removeAttribute('aria-current');
    links[i].style.backgroundColor = '';
  }
  if (!elmnt) return;
  elmnt.classList.add('active');
  elmnt.setAttribute('aria-current', 'page');
  if (color) elmnt.style.setProperty('--tab-color', color);
}

// Legacy pages: one .tabcontent block per tab
function openPage(pageName, elmnt, color) {
  const tabs = document.getElementsByClassName('tabcontent');
  for (let i = 0; i < tabs.length; i++) tabs[i].style.display = 'none';
  const page = document.getElementById(pageName);
  if (page) page.style.display = 'block';
  setActiveTab(elmnt, color);
}

// Current CSE query from the URL hash (#gsc.q=...)
function currentQuery() {
  const m = /[#&]gsc\.q=([^&]*)/.exec(location.hash);
  if (!m) return '';
  let q = m[1];
  try { q = decodeURIComponent(q.replace(/\+/g, ' ')); } catch (_) {}
  return q.trim().toLowerCase();
}

// Pages whose tabs carry data-q share one CSE widget: highlight the tab for the current query
function syncTabsToQuery() {
  const tabs = document.querySelectorAll('.tablink[data-q]');
  if (!tabs.length) return false;
  const q = currentQuery();
  let match = null;
  tabs.forEach(t => { if (t.dataset.q.toLowerCase() === q) match = t; });
  setActiveTab(match, match && match.dataset.color);
  return true;
}
window.addEventListener('hashchange', syncTabsToQuery);

document.addEventListener('DOMContentLoaded', () => {
  if (syncTabsToQuery()) return;
  const def = document.getElementById('defaultOpen');
  if (def) def.click();
});

/* ---------- Side Navigation ---------- */
function openNav() {
  const nav = document.getElementById('mySidenav');
  if (!nav) return;
  nav.style.width = '355px';
  document.body.classList.add('nav-open');
}
function closeNav() {
  const nav = document.getElementById('mySidenav');
  if (nav) nav.style.width = '0';
  document.body.classList.remove('nav-open');
}
// Tap outside the drawer or press Esc to close it
document.addEventListener('click', e => {
  if (!document.body.classList.contains('nav-open')) return;
  if (e.target.closest('#mySidenav, #myBtnn')) return;
  closeNav();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });

/* ---------- Info Panel Toggle ---------- */
(function () {
  const chatBtns = document.getElementsByClassName('chat');
  for (let i = 0; i < chatBtns.length; i++) {
    chatBtns[i].addEventListener('click', function () {
      const panel = this.nextElementSibling;
      if (!panel) return;
      const isOpen = panel.style.display === 'block';
      panel.style.display = isOpen ? 'none' : 'block';
      this.setAttribute('aria-expanded', String(!isOpen));
    });
  }
})();

/* ---------- Ribbon / Accordion ---------- */
(function () {
  const accordions = document.getElementsByClassName('accordion');
  for (let i = 0; i < accordions.length; i++) {
    accordions[i].addEventListener('click', function () {
      const panel = this.nextElementSibling;
      if (!panel) return;
      if (panel.style.maxHeight) {
        panel.style.maxHeight = null;
        this.setAttribute('aria-expanded', 'false');
      } else {
        panel.style.maxHeight = panel.scrollHeight + 'px';
        this.setAttribute('aria-expanded', 'true');
      }
    });
  }
})();

/* ---------- Live Clock ---------- */
const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function updateClock() {
  const d = new Date();
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  const text = `${h}:${m}:${s} ${ampm} · ${MONTHS[d.getMonth()]} ${d.getDate()}`;

  ['clockbox', 'clockDisplay'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  });
}

updateClock();
setInterval(updateClock, 1000);

/* ---------- Search results: loading skeleton ---------- */
// Called from the window.__gcse callbacks defined inline on search pages
function tkShowSkeleton() {
  const sk = document.getElementById('tkSkeleton');
  if (sk) sk.hidden = false;
}
function tkHideSkeleton() {
  const sk = document.getElementById('tkSkeleton');
  if (sk) sk.hidden = true;
}
// Never leave the skeleton up if CSE is blocked or slow
setTimeout(tkHideSkeleton, 10000);
