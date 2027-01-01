/* ================================================================
   TeaKadai – reader view
   Loaded on demand by script.js the first time a news link is tapped
   (needs vendor/Readability.js and vendor/purify.min.js first).

   Flow: relay fetches the article HTML -> DOMParser (scripts never run)
   -> Readability extracts the story -> DOMPurify strips anything
   unsafe -> shown in a full-screen sheet. Any failure shows
   "Open original" instead, so a news link is never a dead end.
   ================================================================ */
(function () {
  'use strict';
  if (window.TKReader) return;

  var SIZE_KEY = 'tk-reader-size';
  var SIZES = [15, 16, 17, 19, 21];          // px, reader body text
  var FETCH_TIMEOUT = 15000;

  var root, bodyEl, barSrc, originalLink, progress, closeBtn;
  var controller = null, opener = null, pushed = false, isOpen = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(name) { var i = el('i', 'material-icons', name); i.setAttribute('aria-hidden', 'true'); return i; }
  function host(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  // Some sites put a URL in og:site_name; show the bare domain instead
  function siteName(art, url) {
    var s = (art.siteName || '').trim();
    return !s || /^https?:|\//i.test(s) ? host(url) : s;
  }

  /* ---------- Build the sheet once ---------- */
  function build() {
    root = el('div', 'tk-reader');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Reader view');
    root.hidden = true;
    root.tabIndex = -1;

    var bar = el('div', 'tk-reader__bar');
    closeBtn = el('button', 'tk-reader__btn');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close reader');
    closeBtn.title = 'Back to news';
    closeBtn.appendChild(icon('arrow_back'));
    closeBtn.addEventListener('click', close);

    barSrc = el('div', 'tk-reader__src');

    var smaller = el('button', 'tk-reader__btn tk-reader__btn--txt', 'A−');
    smaller.type = 'button';
    smaller.setAttribute('aria-label', 'Smaller text');
    smaller.addEventListener('click', function () { setSize(getSize() - 1); });
    var larger = el('button', 'tk-reader__btn tk-reader__btn--txt', 'A+');
    larger.type = 'button';
    larger.setAttribute('aria-label', 'Larger text');
    larger.addEventListener('click', function () { setSize(getSize() + 1); });

    originalLink = el('a', 'tk-reader__btn');
    originalLink.target = '_blank';
    originalLink.rel = 'noopener noreferrer';
    originalLink.setAttribute('aria-label', 'Open original article');
    originalLink.title = 'Open original';
    originalLink.appendChild(icon('open_in_new'));

    bar.append(closeBtn, barSrc, smaller, larger, originalLink);
    progress = el('div', 'tk-reader__progress');
    bar.appendChild(progress);

    bodyEl = el('div', 'tk-reader__scroll');
    bodyEl.addEventListener('scroll', onScroll, { passive: true });

    root.append(bar, bodyEl);
    document.body.appendChild(root);

    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    window.addEventListener('popstate', function () { if (isOpen) { pushed = false; close(); } });
    applySize();
  }

  /* ---------- Text size ---------- */
  function getSize() {
    var v = parseInt(localStorage.getItem(SIZE_KEY), 10);
    return isNaN(v) ? 1 : Math.max(0, Math.min(SIZES.length - 1, v));
  }
  function setSize(i) {
    i = Math.max(0, Math.min(SIZES.length - 1, i));
    try { localStorage.setItem(SIZE_KEY, String(i)); } catch (e) {}
    applySize();
  }
  function applySize() { root.style.setProperty('--tkr-size', SIZES[getSize()] + 'px'); }

  function onScroll() {
    var max = bodyEl.scrollHeight - bodyEl.clientHeight;
    progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, bodyEl.scrollTop / max) : 0) + ')';
  }

  /* ---------- States ---------- */
  function setSource(url) {
    barSrc.textContent = '';
    barSrc.appendChild(icon('article'));
    barSrc.appendChild(el('span', '', host(url)));
    originalLink.href = url;
  }

  function showLoading(title) {
    bodyEl.textContent = '';
    var wrap = el('div', 'tk-reader__page');
    if (title) wrap.appendChild(el('h1', 'tk-reader__title', title));
    var sk = el('div', 'tk-reader__skeleton');
    sk.setAttribute('aria-label', 'Loading article');
    for (var i = 0; i < 7; i++) sk.appendChild(el('div', 'tk-skel-line' + (i === 0 ? ' sm' : '')));
    wrap.appendChild(sk);
    bodyEl.appendChild(wrap);
  }

  function showError(url, reason) {
    bodyEl.textContent = '';
    var wrap = el('div', 'tk-reader__page tk-reader__error');
    wrap.appendChild(icon('chrome_reader_mode'));
    wrap.appendChild(el('h2', '', 'Reader view isn’t available for this article'));
    wrap.appendChild(el('p', '', reason || 'The site didn’t return a readable story.'));
    var a = el('a', 'tk-reader__cta');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.append(icon('open_in_new'), document.createTextNode(' Open on ' + (host(url) || 'original site')));
    wrap.appendChild(a);
    bodyEl.appendChild(wrap);
  }

  function showArticle(art, url) {
    bodyEl.textContent = '';
    var page = el('article', 'tk-reader__page');
    if (art.lang) page.lang = art.lang;
    if (art.dir) page.dir = art.dir;

    var site = siteName(art, url);
    var meta = el('div', 'tk-reader__kicker', site);
    page.appendChild(meta);
    page.appendChild(el('h1', 'tk-reader__title', art.title || ''));

    var bits = [];
    if (art.byline) bits.push(art.byline);
    if (art.publishedTime) {
      var d = new Date(art.publishedTime);
      if (!isNaN(d)) bits.push(d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
    }
    var words = (art.textContent || '').trim().split(/\s+/).length;
    bits.push(Math.max(1, Math.round(words / 200)) + ' min read');
    page.appendChild(el('div', 'tk-reader__byline', bits.join(' · ')));

    var content = el('div', 'tk-reader__content');
    content.innerHTML = art.safeContent;           // sanitised by DOMPurify below
    page.appendChild(content);

    var foot = el('footer', 'tk-reader__foot');
    var a = el('a', 'tk-reader__cta');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.append(icon('open_in_new'), document.createTextNode(' Read on ' + site));
    foot.appendChild(a);
    foot.appendChild(el('p', '', 'Reader view by TeaKadai · Article © ' + site));
    page.appendChild(foot);

    bodyEl.appendChild(page);
    bodyEl.scrollTop = 0;
    onScroll();
  }

  /* ---------- Fetch + extract ---------- */
  var purifyReady = false;
  function setupPurify() {
    if (purifyReady) return;
    purifyReady = true;
    window.DOMPurify.addHook('afterSanitizeAttributes', function (node) {
      if (node.tagName === 'A') {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer nofollow');
      } else if (node.tagName === 'IMG') {
        node.setAttribute('loading', 'lazy');
        node.setAttribute('decoding', 'async');
        node.setAttribute('referrerpolicy', 'no-referrer');   // many sites refuse hot-linked images with a foreign referrer
        node.removeAttribute('width');
        node.removeAttribute('height');
      }
    });
  }

  function extract(html, url) {
    var doc = new DOMParser().parseFromString(html, 'text/html');   // inert: no scripts run, nothing loads
    var base = doc.createElement('base');
    base.href = url;
    if (doc.head) doc.head.insertBefore(base, doc.head.firstChild);
    var art = new window.Readability(doc, { charThreshold: 250 }).parse();
    if (!art || !art.content || (art.textContent || '').trim().length < 200) return null;
    setupPurify();
    art.safeContent = window.DOMPurify.sanitize(art.content, {
      FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea', 'iframe', 'frame',
                    'object', 'embed', 'video', 'audio', 'canvas', 'svg', 'math', 'link', 'meta', 'base'],
      FORBID_ATTR: ['style', 'class', 'id'],
      ALLOW_DATA_ATTR: false,
    });
    return art;
  }

  function load(url, endpoint) {
    if (controller) controller.abort();
    controller = new AbortController();
    var ctl = controller;
    var timer = setTimeout(function () { ctl.abort(); }, FETCH_TIMEOUT);
    var sep = endpoint.indexOf('?') === -1 ? '?' : '&';

    return fetch(endpoint + sep + 'url=' + encodeURIComponent(url), { signal: ctl.signal, credentials: 'omit' })
      .then(function (res) {
        if (!res.ok) throw new Error(res.status === 504 ? 'The site took too long to respond.' : 'The site couldn’t be reached from reader view.');
        var finalUrl = res.headers.get('X-Final-URL') || url;
        return res.text().then(function (html) { return { html: html, url: finalUrl }; });
      })
      .then(function (r) {
        if (ctl !== controller) return;             // a newer article was opened
        var art = extract(r.html, r.url);
        if (!art) throw new Error('This page doesn’t look like a news story (or it’s behind a paywall).');
        showArticle(art, url);
      })
      .catch(function (err) {
        if (ctl !== controller || !isOpen) return;
        showError(url, err && err.name === 'AbortError' ? 'The site took too long to respond.' : err && err.message);
      })
      .then(function () { clearTimeout(timer); });
  }

  /* ---------- Open / close ---------- */
  function open(url, opts) {
    opts = opts || {};
    if (!root) build();
    opener = document.activeElement;
    setSource(url);
    showLoading(opts.title);
    root.hidden = false;
    // next frame so the slide-up transition runs
    requestAnimationFrame(function () { root.classList.add('is-open'); });
    document.documentElement.classList.add('tk-reader-open');
    isOpen = true;
    if (!pushed) {
      try { history.pushState({ tkReader: 1 }, ''); pushed = true; } catch (e) {}
    }
    root.focus({ preventScroll: true });   // dialog itself, so no focus ring flashes on the back button
    return load(url, opts.endpoint);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    if (controller) { controller.abort(); controller = null; }
    root.classList.remove('is-open');
    document.documentElement.classList.remove('tk-reader-open');
    setTimeout(function () { if (!isOpen) { root.hidden = true; bodyEl.textContent = ''; } }, 260);
    if (pushed) { pushed = false; try { history.back(); } catch (e) {} }
    if (opener && opener.focus) { try { opener.focus({ preventScroll: true }); } catch (e) {} }
  }

  window.TKReader = { open: open, close: close };
})();
