/*
 * Comix wrapper shield.
 * Injected at document start (before the page's own scripts) and again on
 * page finished as a fallback for older WebView builds.
 *
 * Layers:
 *   1. CSS hides sponsor banners, PWA install banner and common ad slots.
 *   2. MutationObserver removes injected full-screen click-hijack overlays
 *      and third-party ad scripts/iframes that show up after load.
 *   3. window.open is neutered so popunders never open an ad page.
 *   4. Liquid glass UI layer (phase 1): restyles existing home elements
 *      in place. Fail-safe and separate from the ad blocker above.
 * Network-level blocking of ad hosts lives in MainActivity.java.
 */
(function () {
  'use strict';
  if (window.__comixShieldInstalled) return;
  window.__comixShieldInstalled = true;

  /*
   * Kill-switch / feature flags - survives rebuilds without APK update.
   * Usage:
   *   URL:    https://comix.ws/home?cg_no_home=1 or ?cg_no_glass=1 or ?cg_no_adblock=1
   *   Console (Eruda): localStorage.setItem('cg_flags','{"home":false}') then reload
   *   API:    __comixDisable('home') / __comixDisable('glass') / __comixDisable('adblock')
   *           __comixEnable('home') / __comixEnable('all')
   *   Check:  __comixFlags()
   */
  var CG_FLAGS = {};
  try {
    var _saved = null;
    try { _saved = JSON.parse(localStorage.getItem('cg_flags') || '{}'); } catch (e2) { _saved = {}; }
    for (var _k in _saved) { if (_saved.hasOwnProperty(_k)) CG_FLAGS[_k] = _saved[_k]; }
  } catch (e) {}
  try {
    var _qs = location.search || '';
    if (_qs.indexOf('cg_no_home=1') !== -1) CG_FLAGS.home = false;
    if (_qs.indexOf('cg_no_glass=1') !== -1) CG_FLAGS.glass = false;
    if (_qs.indexOf('cg_no_adblock=1') !== -1) CG_FLAGS.adblock = false;
    if (_qs.indexOf('cg_no_all=1') !== -1) { CG_FLAGS.home = false; CG_FLAGS.glass = false; CG_FLAGS.adblock = false; }
  } catch (e) {}
  function cgEnabled(name, def) {
    if (name in CG_FLAGS) return !!CG_FLAGS[name];
    return def !== false;
  }
  try {
    window.__comixFlags = function () { return { flags: CG_FLAGS, saved: (function(){ try{return JSON.parse(localStorage.getItem('cg_flags')||'{}')}catch(e){return{}} })() }; };
    window.__comixDisable = function (what) {
      try {
        var f = {}; try { f = JSON.parse(localStorage.getItem('cg_flags') || '{}'); } catch (e) { f = {}; }
        if (what === 'all') { f.home = false; f.glass = false; f.adblock = false; }
        else { f[what] = false; }
        localStorage.setItem('cg_flags', JSON.stringify(f));
      } catch (e) {}
      location.reload();
    };
    window.__comixEnable = function (what) {
      try {
        var f = {}; try { f = JSON.parse(localStorage.getItem('cg_flags') || '{}'); } catch (e) { f = {}; }
        if (what === 'all' || !what) { f = {}; }
        else { delete f[what]; }
        if (Object.keys(f).length === 0) localStorage.removeItem('cg_flags');
        else localStorage.setItem('cg_flags', JSON.stringify(f));
      } catch (e) {}
      location.reload();
    };
  } catch (e) {}

  var CSS = [
    /* sponsored / promo banners rendered by the site itself */
    '.home-banner',
    '.rpage-chap-ending__banner',
    '.pwa-banner-group',
    'a[rel~="sponsored"]',
    'a[href*="gotaku.to"]',
    'a[href*="asiafilm.org"]',
    /* standard ad slots */
    'ins.adsbygoogle',
    '.adsbygoogle',
    '[id^="google_ads_iframe"]',
    '[id^="ad-"]',
    '[id^="ad_"]',
    '[class^="ad-"]',
    '[class*=" ad-"]',
    '[data-ad]',
    '[data-ad-slot]',
    'iframe[src*="doubleclick"]',
    'iframe[src*="googlesyndication"]',
    'iframe[src*="adsterra"]',
    'iframe[src*="propellerads"]',
    'iframe[src*="monetag"]',
    'iframe[src*="exoclick"]',
    'iframe[src*="popads"]',
    'iframe[src*="popcash"]',
    /* full-screen click-hijack overlays injected outside the app */
    'body > a[target="_blank"][style*="position: fixed"]',
    'body > a[target="_blank"][style*="position:fixed"]',
    'a[target="_blank"][style*="z-index: 9999999"]',
    'a[target="_blank"][style*="z-index:9999999"]'
  ].join(',') + '{display:none !important;visibility:hidden !important;pointer-events:none !important;}';

  function injectCss() {
    if (!cgEnabled('adblock', true)) return;
    if (document.getElementById('__comix_shield_css')) return;
    var parent = document.head || document.documentElement;
    if (!parent) {
      setTimeout(injectCss, 0);
      return;
    }
    var style = document.createElement('style');
    style.id = '__comix_shield_css';
    style.textContent = CSS;
    parent.appendChild(style);
  }
  injectCss();

  var AD_HOST_RE = /(^|\.)(doubleclick\.net|googleadservices\.com|googlesyndication\.com|adsterra\.(com|org)|highperformanceformat\.com|profitableroi\.com|propellerads\.com|propellerclick\.com|onclickads\.net|popads\.net|popcash\.net|popmyads\.com|exoclick\.com|juicyads\.com|hilltopads\.net|adcash\.com|clickadu\.com|clickaine\.com|admaven\.com|ad-maven\.com|monetag\.com|mgid\.com|outbrain\.com|taboola\.com|revcontent\.com|adnxs\.com|criteo\.com|pubmatic\.com|rubiconproject\.com|openx\.net|amazon-adsystem\.com|adform\.net|smartadserver\.com|adriver\.ru|trafficstars\.com|trafficjunky\.com|ero-advertising\.com|adspyglass\.com|adskeeper\.com|bidgear\.com|asiafilm\.org|gotaku\.to)$/i;

  var SHARE_HOST_RE = /(^|\.)(comix\.ws|twitter\.com|x\.com|facebook\.com|api\.whatsapp\.com|wa\.me|t\.me|telegram\.me|reddit\.com|pinterest\.com|tumblr\.com)$/i;
  var OAUTH_HOST_RE = /(^|\.)(accounts\.google\.com|accounts\.youtube\.com|google\.com|gstatic\.com|googleusercontent\.com|apis\.google\.com|challenges\.cloudflare\.com)$/i;

  function hostOf(url) {
    try {
      return new URL(String(url), location.href).hostname.toLowerCase();
    } catch (e) {
      return '';
    }
  }

  function isAdUrl(url) {
    var h = hostOf(url);
    return !!h && AD_HOST_RE.test(h);
  }

  function insideReact(el) {
    return !!(el && el.closest && el.closest('#app-root, #toast-root'));
  }

  function isFullscreenOverlay(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName;
    if (tag !== 'A' && tag !== 'IFRAME' && tag !== 'DIV') return false;
    var s;
    try {
      s = window.getComputedStyle(el);
    } catch (e) {
      return false;
    }
    if (!s || s.position !== 'fixed') return false;
    var z = parseInt(s.zIndex, 10) || 0;
    if (z < 1000) return false;
    var rect = el.getBoundingClientRect();
    return rect.width >= window.innerWidth * 0.8 && rect.height >= window.innerHeight * 0.5;
  }

  function shouldRemove(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === '__comix_shield_css' || el.id === '__comix_glass_css' || el.id === '__cg_home2' || el.id === '__cg_dock') return false;
    var tag = el.tagName;

    // Third-party ad scripts / frames loading from a known ad host.
    if (tag === 'IFRAME' || tag === 'SCRIPT') {
      var src = el.getAttribute('src') || '';
      if (src && isAdUrl(src)) return true;
    }

    // Full-screen invisible click-hijack anchors (like the asiafilm overlay).
    if ((tag === 'A' || tag === 'IFRAME') && isFullscreenOverlay(el)) return true;
    if (tag === 'DIV' && isFullscreenOverlay(el) && !insideReact(el)) return true;

    // Ad links injected outside the React app.
    if (tag === 'A') {
      var href = el.getAttribute('href') || '';
      if (href && isAdUrl(href) && !insideReact(el)) return true;
    }
    return false;
  }

  function removeSafe(el) {
    try {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (e) {}
  }

  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    if (shouldRemove(node)) {
      removeSafe(node);
      return;
    }
    if (node.querySelectorAll) {
      var list = node.querySelectorAll('a[target="_blank"], iframe, script[src]');
      for (var i = 0; i < list.length; i++) {
        if (shouldRemove(list[i])) removeSafe(list[i]);
      }
    }
  }

  function startObserver() {
    if (!cgEnabled('adblock', true)) return;
    var root = document.documentElement;
    if (!root) {
      setTimeout(startObserver, 0);
      return;
    }
    var mo = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType === 1) scan(n);
          }
        } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
          var t = m.target.tagName;
          if (t === 'A' || t === 'IFRAME' || t === 'SCRIPT') scan(m.target);
        }
      }
    });
    mo.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'src', 'style']
    });
    scan(root);
  }
  startObserver();

  // Intercept "Continue with Google" clicks that would open a flaky popup:
  // force a same-page navigation so MainActivity's OAuth handling takes over.
  document.addEventListener('click', function (e) {
    try {
      var t = e.target;
      if (!t) return;
      var btn = t.closest ? t.closest('button, a, [role="button"]') : null;
      if (!btn) return;
      var label = (btn.textContent || '').toLowerCase();
      if (label.indexOf('continue with google') === -1 && label.indexOf('sign in with google') === -1) return;
      // Let the site's own handler run, but if it tries window.open we already forced location.href
      // as fallback. No preventDefault needed.
    } catch (err) {}
  }, true);

  // Kill popunders: only same-site windows, OAuth/captcha and known share links survive.
  var origOpen = window.open;
  window.open = function (url, target, features) {
    try {
      if (url == null || url === '') return null;
      var h = hostOf(url);
      if (!h) return null;
      if (h === 'comix.ws' || h.endsWith('.comix.ws')) {
        return origOpen.call(window, url, target, features);
      }
      if (OAUTH_HOST_RE.test(h)) {
        // Google OAuth: in Waydroid, popup WebViews are flaky and get stuck on password.
        // Force same-window navigation for google auth so the main WebView handles it.
        if (h === 'accounts.google.com' || h.indexOf('accounts.google') === 0) {
          location.href = new URL(String(url), location.href).href;
          return null;
        }
        return origOpen.call(window, url, target, features);
      }
      if (SHARE_HOST_RE.test(h)) {
        // Let the native layer route share links to the external browser.
        location.href = new URL(String(url), location.href).href;
      }
    } catch (e) {}
    return null;
  };

  /*
   * Liquid glass UI layer (phases 1 to 7).
   * Phase 1 restyles existing home elements in place: floating glass
   * header, announcement card, share tiles, carousel controls, cover
   * action buttons, chapter chips and progress rings. No layout,
   * content or navigation changes, and no bottom dock.
   * Phase 2 restyles the reader chrome in place (floating controls,
   * bottom bar, progress segments, chapter nav). Prev/next chapter,
   * tap show/hide and auto-scroll stay with the site's own controls.
   * Everything here is fail-safe: a broken selector or DOM change must
   * never take the ad blocker above down with it.
   */
  /*
   * Accent follows the site's own Theme setting (Settings > Display > Theme):
   * the site publishes --accent-rgb per theme, and every cyan in this file is
   * a --cg-aN variable derived from it. Falls back to the original cyan.
   * The home overlay background likewise follows --bg-rgb, darkened into
   * --cg-bg so it keeps the theme tint without going pure black (or, for a
   * light theme, staying light under the overlay's light text).
   */
  var accentKey = '';
  var bgKey = '';
  function hslToRgb(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function applyAccent() {
    var root = document.documentElement;
    if (!root) return;
    var bgm = (getComputedStyle(root).getPropertyValue('--bg-rgb') || '').trim().split(/[\s,]+/).map(Number);
    if (bgm.length >= 3 && !bgm.slice(0, 3).some(isNaN)) {
      var bgNow = bgm.slice(0, 3).join();
      if (bgNow !== bgKey) {
        bgKey = bgNow;
        var bf = 0.82, bmax = Math.max(bgm[0], bgm[1], bgm[2]) * bf;
        if (bmax > 64) bf *= 64 / bmax;
        root.style.setProperty('--cg-bg', bgm.slice(0, 3).map(function (v) { return Math.round(v * bf); }).join(' '));
      }
    }
    var m = (getComputedStyle(root).getPropertyValue('--accent-rgb') || '').trim().split(/[\s,]+/).map(Number);
    if (m.length < 3 || m.slice(0, 3).some(isNaN)) m = [102, 232, 250];
    var key = m.slice(0, 3).join();
    if (key === accentKey) return;
    accentKey = key;
    var r = m[0] / 255, g = m[1] / 255, b = m[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    var h = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    root.style.setProperty('--cg-hue', Math.round(h - 187) + 'deg'); // logo art is cyan (hue ~187)
    var k = sat / 0.936; // keep the original cyan ramp exact for the default theme
    [['a2', 0.935, 0.8176, -1], ['a3', 0.923, 0.690, 0], ['a4', 0.857, 0.533, 1], ['a6', 0.913, 0.365, 5]].forEach(function (t) {
      root.style.setProperty('--cg-' + t[0], hslToRgb((h + t[3] + 360) % 360, Math.min(1, t[1] * k), t[2]).join(','));
    });
    // Continue Reading hero gradient stops: the accent hue swept -32/0/+32
    // degrees at IG-like lightness, so the ring varies like the old
    // purple/pink/amber gradient but stays in the theme's hue family.
    [['g1', -32, 0.55], ['g2', 0, 0.47], ['g3', 32, 0.52]].forEach(function (t) {
      root.style.setProperty('--cg-' + t[0], hslToRgb((h + t[1] + 360) % 360, Math.min(1, 0.85 * k), t[2]).join(','));
    });
  }
  try { applyAccent(); } catch (e) {}

  // Bottom dock shared by the home overlay and the in-place glass pages.
  var DOCK_DEFS = [
    ['Home', '/home', '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9v11h14V9"/>'],
    ['Browse', '/browse', '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'],
    ['Community', '/community', '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/>'],
    ['Profile', '/user', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>'],
    ['Settings', null, '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>']
  ];
  function dockGo(href) {
    // SPA navigation through the site's router; falls back to a full load
    try {
      history.pushState(null, '', href);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch (e) { location.href = href; }
  }
  function buildDock(active) {
    var NS = 'http://www.w3.org/2000/svg';
    var dock = document.createElement('div');
    dock.className = 'cg2-dock cg2-glass';
    DOCK_DEFS.forEach(function (dd) {
      var item = document.createElement('a');
      item.className = 'cg2-dockitem' + (dd[1] && dd[1] === active ? ' on' : '');
      if (dd[1]) {
        item.href = dd[1];
        item.addEventListener('click', function (e) {
          if (e.button || e.ctrlKey || e.metaKey) return;
          e.preventDefault();
          if (location.pathname + location.search !== dd[1]) dockGo(dd[1]);
        });
      } else {
        // opens the site's own Settings dialog (mounted on <body>, above the overlay by CSS)
        item.addEventListener('click', function () {
          var sb = document.querySelector('button.icon-btn[aria-label="Settings"]');
          if (sb) sb.click();
        });
      }
      var ic = document.createElement('span');
      ic.className = 'cg2-ic';
      var s = document.createElementNS(NS, 'svg');
      s.setAttribute('width', 18); s.setAttribute('height', 18);
      s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none');
      s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.1');
      s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
      s.innerHTML = dd[2];
      ic.appendChild(s);
      item.appendChild(ic);
      var lb = document.createElement('span');
      lb.textContent = dd[0];
      item.appendChild(lb);
      dock.appendChild(item);
    });
    return dock;
  }

  // Ribbon Book logo (Kenari generation, tight transparent crop), 144px wide
  var LOGO_URI = 'data:image/png;base64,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';

  function tagTopLogo() {
    var a = document.querySelector('.topnav a.logo');
    if (!a || a.querySelector('.__cg-top-logo')) return;
    var img = document.createElement('img');
    img.className = '__cg-top-logo';
    img.src = LOGO_URI;
    img.alt = 'ComixPlus';
    img.setAttribute('aria-hidden', 'true');
    a.appendChild(img);
    if (!a.querySelector('.__cg-top-word')) {
      var word = document.createElement('span');
      word.className = '__cg-top-word';
      word.appendChild(document.createTextNode('Comix '));
      var plus = document.createElement('span');
      plus.className = '__cg-plus';
      plus.textContent = 'Plus';
      word.appendChild(plus);
      a.appendChild(word);
    }
  }

  function initGlassUI() {
    // Browse defaults to the poster grid; the site's own toggle still wins once used.
    try {
      if (/^\/browse/.test(location.pathname) && localStorage.getItem('list.view') === null) {
        localStorage.setItem('list.view', '"grid"');
      }
    } catch (e) {}
    var GLASS_CSS = [
      'body.__cg-ui .topnav,body.__cg-title .topnav,body.__cg-community .topnav,body.__cg-profile .topnav,body.__cg-collections .topnav{position:sticky !important;top:8px !important;left:12px !important;right:12px !important;width:auto !important;z-index:900 !important;margin:10px 12px 0 !important;border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.08) 45%, rgba(255,255,255,.04) 70%, rgba(255,255,255,.10)) !important;-webkit-backdrop-filter:blur(18px) saturate(180%) brightness(1.06) !important;backdrop-filter:blur(18px) saturate(180%) brightness(1.06) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), inset 0 -1px 1px rgba(255,255,255,.08), 0 10px 34px rgba(0,0,0,.38) !important;}',
      'body .topnav a.logo{display:inline-flex !important;align-items:center !important;flex:none !important;width:auto !important;}',
      'body .topnav a.logo>svg{display:none !important;}',
      'body .topnav a.logo .__cg-top-logo{width:38px !important;height:32px !important;flex:none !important;object-fit:contain !important;filter:hue-rotate(var(--cg-hue,0deg)) drop-shadow(0 2px 6px rgba(var(--cg-a4,34,211,238),.35)) !important;}',
      'body .topnav a.logo .__cg-top-word{font-weight:800 !important;font-size:15px !important;line-height:1 !important;letter-spacing:.01em !important;color:#eef4ff !important;margin-left:6px !important;white-space:nowrap !important;text-shadow:0 1px 8px rgba(0,0,0,.35) !important;}',
      'body .topnav a.logo .__cg-top-word .__cg-plus{background:linear-gradient(120deg,rgb(var(--cg-a2,165,243,252)),rgb(var(--cg-a4,34,211,238))) !important;-webkit-background-clip:text !important;background-clip:text !important;color:transparent !important;-webkit-text-fill-color:transparent !important;font-weight:900 !important;}',
      'body.__cg-ui .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-ui .topnav::before,body.__cg-ui .topnav::after,body.__cg-ui .topnav__inner::before,body.__cg-ui .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-ui .announce{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.15), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.06)), rgba(31,36,44,.78) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 3px 0 0 rgb(var(--cg-a4,34,211,238)), inset 0 1px 0 rgba(255,255,255,.35), 0 14px 34px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .section__controls .nav-btn{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.18), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-ui .card__action{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.08)), rgba(8,10,14,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.6), 0 5px 16px rgba(0,0,0,.4) !important;color:#fff !important;}',
      'body.__cg-ui .card__action--menu{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.38), rgba(var(--cg-a4,34,211,238),.18)), rgba(8,10,14,.28) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border-color:rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 5px 16px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .__cg-chip{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,.08)), rgba(8,10,14,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 5px 16px rgba(0,0,0,.4) !important;}',
      'body.__cg-ui .__cg-ringwrap{border-radius:999px !important;background:rgba(8,10,14,.30) !important;-webkit-backdrop-filter:blur(7px) !important;backdrop-filter:blur(7px) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 12px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .__cg-ringtext{border-radius:999px !important;background:rgba(8,10,14,.38) !important;-webkit-backdrop-filter:blur(7px) !important;backdrop-filter:blur(7px) !important;border:1px solid rgba(255,255,255,.4) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 12px rgba(0,0,0,.35) !important;}',
      'body.__cg-reader .rpage-floatctl__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.08)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(14px) saturate(170%) !important;backdrop-filter:blur(14px) saturate(170%) !important;border:1px solid rgba(255,255,255,.42) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.4) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-floatctl__chap{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.08)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(14px) saturate(170%) !important;backdrop-filter:blur(14px) saturate(170%) !important;border:1px solid rgba(255,255,255,.42) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.4) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-bottombar{background:linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,.05)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border-top:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 -8px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-reader .rpage-bottombar .rpage-iconbtn,body.__cg-reader .rpage-zoom__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-progress__seg.is-active{background:rgb(var(--cg-a4,34,211,238)) !important;box-shadow:0 0 10px rgba(var(--cg-a4,34,211,238),.95) !important;}',
      'body.__cg-reader .rpage-chap-ending__nav-btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.35) !important;color:#fff !important;}',
      'body.__cg-reader .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-title .topnav::before,body.__cg-title .topnav::after,body.__cg-title .topnav__inner::before,body.__cg-title .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-title .mpage__poster .poster{border-radius:18px !important;overflow:hidden !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 14px 34px rgba(0,0,0,.45) !important;}',
      'body.__cg-title .mpage__badge:not(.mpage__badge--rank){border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__reviews-chip{border-radius:14px !important;background:linear-gradient(150deg, rgba(255,255,255,.15), rgba(255,255,255,.05) 45%, rgba(74,222,128,.07)), rgba(31,36,44,.72) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 10px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .mpage__covers-link{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.32) !important;}',
      'body.__cg-title .mpage__read{border-radius:16px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.85), rgba(var(--cg-a4,34,211,238),.62)) !important;-webkit-backdrop-filter:blur(10px) saturate(170%) !important;backdrop-filter:blur(10px) saturate(170%) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.75), inset 0 -1px 1px rgba(var(--cg-a6,8,145,178),.35), 0 10px 30px rgba(var(--cg-a4,34,211,238),.28) !important;}',
      'body.__cg-title .mpage__follow-btn,body.__cg-title .mpage__collect-btn{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,32,44,.55) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(var(--cg-a3,103,232,249),.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 8px 24px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .mpage__cta-icon{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.32) !important;}',
      'body.__cg-title .mpage__details-shell-toggle{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.15), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__tags-more{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .mchap-search{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__group .ubtn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mchap-toolbar__sort{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mchap-toolbar__sort .useg__btn.is-on{border-radius:10px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-title .mchap-item{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-title .__cg-row-current{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.20), rgba(var(--cg-a4,34,211,238),.08)), rgba(13,42,52,.92) !important;border-color:rgba(var(--cg-a3,103,232,249),.45) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 8px 24px rgba(var(--cg-a6,8,145,178),.25) !important;}',
      'body.__cg-browse .filter-search{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .filter-search input{background:transparent !important;}',
      'body.__cg-browse .filter-adv-toggle{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .filter-grid .fdrop__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .filter-actions .btn,body.__cg-browse .filter-adjust__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .view-toggle{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .view-toggle__btn.is-active{border-radius:9px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-browse .lrow{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-browse .lrow .poster{border-radius:12px !important;overflow:hidden !important;}',
      '@media (max-width:640px){body.__cg-browse .lrow{grid-template-columns:72px 1fr !important;gap:10px !important;padding:8px !important;}body.__cg-browse .lrow__body{gap:4px !important;}body.__cg-browse .lrow__title{font-size:14px !important;}body.__cg-browse .lrow__meta{font-size:11.5px !important;gap:6px !important;}body.__cg-browse .lrow__desc{display:-webkit-box !important;-webkit-line-clamp:2 !important;font-size:12px !important;line-height:1.45 !important;margin:2px 0 0 !important;}body.__cg-browse .lrow__foot{font-size:11px !important;}body.__cg-browse .lrow .card__action{width:20px !important;height:20px !important;}}',
      'body.__cg-browse .list-grid--cards .card{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      '@media (max-width:640px){body.__cg-browse .list-grid--cards{grid-template-columns:repeat(3,minmax(0,1fr)) !important;gap:12px 8px !important;}body.__cg-browse .list-grid--cards .card__title{font-size:11.5px !important;line-height:1.25 !important;}body.__cg-browse .list-grid--cards .card__meta{font-size:9.5px !important;gap:4px !important;}body.__cg-browse .list-grid--cards .card__body{padding:0 4px 4px !important;gap:2px !important;}body.__cg-browse .list-grid--cards .card__action{width:22px !important;height:22px !important;}}',
      'body.__cg-browse .list-grid--cards .poster{border-radius:16px 16px 0 0 !important;overflow:hidden !important;}',
      'body.__cg-ui .search__form,body.__cg-title .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-ui .search__close,body.__cg-title .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-ui .search__browse,body.__cg-title .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.16)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-community .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-community .topnav::before,body.__cg-community .topnav::after,body.__cg-community .topnav__inner::before,body.__cg-community .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-community .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-community .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-community .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.16)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-community .ubtn--primary{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.75), inset 0 -1px 1px rgba(8,47,48,.20), 0 8px 24px rgba(0,0,0,.35) !important;}',
      'body.__cg-community .community__category-trigger{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__nav .utab{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4) !important;}',
      'body.__cg-community .community__nav .utab.is-on{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border-color:rgba(var(--cg-a2,165,243,252),.5) !important;}',
      'body.__cg-community .community__search{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__search input{background:transparent !important;}',
      'body.__cg-community .filter-adjust__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-community .cpost-card{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-community .cpost-flag{border:1px solid rgba(var(--cg-a3,103,232,249),.35) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35) !important;}',
      'body.__cg-community .cpost-menu__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.4) !important;}',
      'body.__cg-global .settings-dialog__panel{border-radius:24px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(20px) saturate(175%) !important;backdrop-filter:blur(20px) saturate(175%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 40px 80px -20px rgba(0,0,0,.6) !important;}',
      'body.__cg-global .settings-dialog__close{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-global .settings-switch-row{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(22,26,33,.85) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 6px 18px rgba(0,0,0,.25) !important;}',
      'body.__cg-global .settings-advanced-row{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(22,26,33,.85) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 6px 18px rgba(0,0,0,.25) !important;}',
      'body.__cg-global .ui-switch{background-image:linear-gradient(135deg, rgba(255,255,255,.35), rgba(255,255,255,.05)) !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35), inset 0 1px 1px rgba(255,255,255,.45) !important;}',
      'body.__cg-global .ui-switch__thumb{box-shadow:0 1px 5px rgba(0,0,0,.4), inset 0 1px 1px rgba(255,255,255,.6) !important;}',
      'body.__cg-global .settings-dialog__foot{background:linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(10,12,16,.35) !important;border-top:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.20) !important;}',
      'body.__cg-global .settings-dialog__reset{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35) !important;}',
      'body.__cg-global .settings-dialog__save{border-radius:12px !important;background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.55), inset 0 1px 1px rgba(255,255,255,.7), 0 8px 24px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-global .__cg-profile-menu{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;overflow:hidden !important;}',
      'body.__cg-global .__cg-profile-head{background:rgba(255,255,255,.07) !important;border-bottom:1px solid rgba(255,255,255,.12) !important;}',
      'body.__cg-global .__cg-signout-row{background:rgba(255,255,255,.06) !important;border-top:1px solid rgba(255,255,255,.12) !important;}',
      'body.__cg-profile .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-profile .topnav::before,body.__cg-profile .topnav::after,body.__cg-profile .topnav__inner::before,body.__cg-profile .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-profile .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-profile .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-profile .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.16)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-profile .pp__hero{border-radius:20px !important;overflow:hidden !important;background:linear-gradient(150deg, rgba(255,255,255,.13), rgba(255,255,255,.04) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 14px 36px rgba(0,0,0,.35) !important;}',
      'body.__cg-profile .pp__avatar .uavatar{box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 8px 22px rgba(0,0,0,.4) !important;}',
      'body.__cg-profile .pp .utab.is-on{color:#fff !important;text-shadow:0 0 14px rgba(var(--cg-a4,34,211,238),.55) !important;}',
      'body.__cg-profile .__cg-section-switch{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-profile .__cg-form-card{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .__cg-form-card input:not([type="file"]):not([type="checkbox"]):not([type="radio"]),body.__cg-profile .__cg-form-card textarea,body.__cg-profile .__cg-form-card select{background:rgba(255,255,255,.07) !important;border:1px solid rgba(255,255,255,.20) !important;border-radius:12px !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12) !important;}',
      'body.__cg-profile .__cg-form-card .ubtn--primary{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.55), inset 0 1px 1px rgba(255,255,255,.7), 0 8px 24px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-profile .__cg-note-bar{border-radius:14px !important;background:linear-gradient(150deg, rgba(255,255,255,.15), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.06)), rgba(31,36,44,.78) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 3px 0 0 rgb(var(--cg-a4,34,211,238)), inset 0 1px 0 rgba(255,255,255,.35), 0 10px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-profile .cm-widget__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-profile .cm-widget__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-profile .__cg-composer{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-profile .__cg-composer textarea{background:transparent !important;}',
      'body.__cg-profile .__cg-empty{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .cm-item{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .__cg-hist-row{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .__cg-hist-row .poster{border-radius:12px !important;overflow:hidden !important;}',
      'body.__cg-profile .__cg-ringwrap{border-radius:999px !important;background:rgba(8,10,14,.30) !important;-webkit-backdrop-filter:blur(7px) !important;backdrop-filter:blur(7px) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 12px rgba(0,0,0,.35) !important;}',
      /* header hamburger menu, present on every route so not route-scoped */
      'body .browse-pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .browse-pop__head{color:rgba(234,246,255,.55) !important;}',
      'body .browse-pop__row:hover,body .browse-pop__row:active{background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;color:#fff !important;}',
      'body .browse-pop__row:hover .browse-pop__row-icon,body .browse-pop__row:active .browse-pop__row-icon{color:rgb(var(--cg-a3,103,232,249)) !important;}',
      'body .browse-pop__all{border-radius:12px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.28), rgba(var(--cg-a4,34,211,238),.14)), rgba(10,12,16,.35) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(var(--cg-a4,34,211,238),.18) !important;color:#eaf6ff !important;}',
      'body .browse-pop__all:hover{color:#fff !important;}',
      'body .browse .icon-btn--active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;box-shadow:inset 0 0 0 1px rgba(var(--cg-a2,165,243,252),.45), inset 0 1px 1px rgba(255,255,255,.4) !important;color:#fff !important;}',
      /* cover surrounds on home cards: poster frame, corner chips, progress ring, action popover */
      'body.__cg-ui .card__poster-wrap .poster,body.__cg-browse .card__poster-wrap .poster{border:1px solid rgba(255,255,255,.42) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.38), inset 0 0 0 1px rgba(255,255,255,.08), 0 0 18px rgba(var(--cg-a4,34,211,238),.12), 0 12px 28px rgba(0,0,0,.40) !important;}',
      'body .card__reading-badge,body .poster__chapter{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,.08)), rgba(8,10,14,.38) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 5px 16px rgba(0,0,0,.35) !important;color:#fff !important;}',
      'body .card__rank{background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)), rgba(8,10,14,.38) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 12px rgba(0,0,0,.35) !important;}',
      'body .card__progress{border-radius:999px !important;-webkit-backdrop-filter:blur(6px) !important;backdrop-filter:blur(6px) !important;}',
      'body .card__progress>svg>circle:first-child{fill:rgba(8,10,14,.32) !important;}',
      'body .card__action.is-on{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.42), rgba(var(--cg-a4,34,211,238),.20)), rgba(8,10,14,.28) !important;border-color:rgba(255,255,255,.55) !important;}',
      'body .card__menu-pop{border-radius:16px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .card__menu-pop .fdrop__item:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body .card__menu-pop .fdrop__item.is-active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.14)) !important;color:rgb(var(--cg-a2,165,243,252)) !important;}',
      /* notifications dropdown and full notifications list */
      'body .notifpop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;overflow:hidden !important;}',
      'body .notifbell .icon-btn--active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;box-shadow:inset 0 0 0 1px rgba(var(--cg-a2,165,243,252),.45), inset 0 1px 1px rgba(255,255,255,.4) !important;color:#fff !important;}',
      'body .notifpop__mark{border-radius:10px !important;}',
      'body .notifpop__mark:hover{background:rgba(255,255,255,.10) !important;}',
      'body .notifpop__tabs{background:rgba(255,255,255,.05) !important;border:1px solid rgba(255,255,255,.10) !important;border-radius:14px !important;padding:4px !important;}',
      'body .notifpop__tab{border-radius:10px !important;}',
      'body .notifpop__tab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .notifpop__tab.is-on{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;color:#fff !important;}',
      'body .notifpop__item{border-radius:12px !important;}',
      'body .notifpop__item:hover{background:rgba(255,255,255,.08) !important;}',
      'body .notifpop__icon{background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;border:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.35) !important;}',
      'body .notifpop__item.is-unread .notifpop__icon{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border-color:rgba(var(--cg-a2,165,243,252),.45) !important;color:rgb(var(--cg-a2,165,243,252)) !important;}',
      'body .notifpop__poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.35) !important;}',
      'body .notifpop__all{border-radius:12px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.28), rgba(var(--cg-a4,34,211,238),.14)), rgba(10,12,16,.35) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(var(--cg-a4,34,211,238),.18) !important;color:#eaf6ff !important;}',
      'body .notifpop__all:hover{color:#fff !important;}',
      'body.__cg-profile .nrow{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-profile .nrow__icon{background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;border:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.35) !important;}',
      'body.__cg-profile .nrow.is-unread .nrow__icon{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border-color:rgba(var(--cg-a2,165,243,252),.45) !important;color:rgb(var(--cg-a2,165,243,252)) !important;}',
      'body.__cg-profile .nrow__poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;}',
      /* title page group filter dropdown panel */
      'body.__cg-title .mpage__group .fdrop__pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body.__cg-title .mpage__group .fdrop__item{border-radius:10px !important;}',
      'body.__cg-title .mpage__group .fdrop__item:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body.__cg-title .mpage__group .fdrop__item.is-active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.14)) !important;color:rgb(var(--cg-a2,165,243,252)) !important;}',
      /* header search popover: recent searches and live results share this panel */
      'body .search-pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.92) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .search-pop__item{border-radius:12px !important;}',
      'body .search-pop__item:hover,body .search-pop__item.is-focused{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .search-pop__clear{border-radius:8px !important;}',
      'body .search-pop__clear:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body .search-pop__remove:hover{background:rgba(255,255,255,.12) !important;border-radius:999px !important;color:#fff !important;}',
      'body .search-pop__thumb{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.35) !important;}',
      'body .search-pop__thumb .poster{border-radius:10px !important;}',
      'body .search-pop__tabs{background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;}',
      'body .search-pop__tab{border-radius:10px !important;}',
      'body .search-pop__tab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .search-pop__tab.is-on{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;color:#fff !important;}',
      'body .search-pop__more{border-radius:12px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.28), rgba(var(--cg-a4,34,211,238),.14)), rgba(10,12,16,.35) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(var(--cg-a4,34,211,238),.18) !important;color:#eaf6ff !important;}',
      'body .search-pop__more:hover{color:#fff !important;}',
      /* audit batch: remaining solid surfaces found by the runtime glass audit */
      'body .icon-btn--active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;box-shadow:inset 0 0 0 1px rgba(var(--cg-a2,165,243,252),.45), inset 0 1px 1px rgba(255,255,255,.4) !important;color:#fff !important;}',
      'body .login-btn{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 20px rgba(var(--cg-a4,34,211,238),.35) !important;}',
      'body .nav-btn{background:linear-gradient(135deg, rgba(255,255,255,.18), rgba(255,255,255,.07)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body .nav-btn:hover:not(:disabled){background:linear-gradient(135deg, rgba(255,255,255,.26), rgba(255,255,255,.10)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .view-more{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .view-more:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .footer{background:linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.02)), rgba(13,17,23,.78) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border-top:1px solid rgba(255,255,255,.14) !important;}',
      'body .btn--soft,body .ubtn--soft{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .btn--soft:hover,body .ubtn--soft:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .modal__card{border-radius:24px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.90) !important;-webkit-backdrop-filter:blur(20px) saturate(175%) !important;backdrop-filter:blur(20px) saturate(175%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 40px 80px -20px rgba(0,0,0,.6) !important;}',
      'body .auth__social{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .auth__social:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;}',
      'body .modal__card .input,body .auth__field input,body .input--area{background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.12) !important;}',
      'body .modal__card .input:focus,body .auth__field input:focus,body .input--area:focus{box-shadow:0 0 0 3px rgba(var(--cg-a4,34,211,238),.28) !important;}',
      'body.__cg-ui .filter-group{background:rgba(255,255,255,.05) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.12) !important;border-radius:12px !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.12) !important;}',
      'body.__cg-ui .filter-btn{border-radius:9px !important;}',
      'body.__cg-ui .filter-btn.is-active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;color:#fff !important;}',
      'body .pager__btn{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .pager__btn:hover:not(:disabled){background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .npager__num:hover,body .npager__nav:hover:not(:disabled){background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .npager__num.is-active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;color:#fff !important;}',
      'body .fdrop__num{background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.18) !important;}',
      'body .fdrop__num:focus{box-shadow:0 0 0 3px rgba(var(--cg-a4,34,211,238),.28) !important;}',
      /* mpage__chip sits on a flat background in dense rows (title and collection tags): no backdrop blur, it forces a repaint per chip per scroll frame for no visible gain. */
      'body.__cg-title .mpage__chip{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__chip:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body.__cg-title .cm-widget__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .cm-widget__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body .cm-empty{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-community .community__category-menu{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.90) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body.__cg-community .community__category-menu .utab{border-radius:12px !important;}',
      'body.__cg-community .community__category-menu .utab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body.__cg-community .community__category-menu .utab.is-on{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.14)) !important;color:rgb(var(--cg-a2,165,243,252)) !important;}',
      'body .footer__baseline{background:rgba(255,255,255,.04) !important;border-top:1px solid rgba(255,255,255,.10) !important;}',
      'body .modal__primary{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;border-radius:12px !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 20px rgba(var(--cg-a4,34,211,238),.35) !important;}',
      /* user collections list and detail, header included via __cg-collections */
      'body.__cg-collections .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-collections .topnav::before,body.__cg-collections .topnav::after,body.__cg-collections .topnav__inner::before,body.__cg-collections .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-collections .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-collections .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-collections .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.16)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-collections .usearch{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .fdrop__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .fdrop__btn:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;}',
      'body .fdrop.is-open .fdrop__btn{box-shadow:0 0 0 3px rgba(var(--cg-a4,34,211,238),.28) !important;}',
      'body .fdrop__pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(var(--cg-a4,34,211,238),.05)), rgba(16,20,27,.90) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .fdrop__pop .fdrop__item{border-radius:10px !important;}',
      'body .fdrop__pop .fdrop__item:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body .fdrop__pop .fdrop__item.is-active{background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.30), rgba(var(--cg-a4,34,211,238),.14)) !important;color:rgb(var(--cg-a2,165,243,252)) !important;}',
      'body.__cg-collections .ucp-card{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-collections .ucp-card:hover{background:linear-gradient(135deg, rgba(255,255,255,.13), rgba(255,255,255,.05)), rgba(22,26,33,.92) !important;}',
      'body.__cg-collections .ucoll,body.__cg-profile .ucoll{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-collections .ucoll:hover,body.__cg-profile .ucoll:hover{background:linear-gradient(135deg, rgba(255,255,255,.13), rgba(255,255,255,.05)), rgba(22,26,33,.92) !important;}',
      'body.__cg-collections .ucoll-empty,body.__cg-profile .ucoll-empty{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-collections .ucp-card__item a,body.__cg-collections .ucoll__item a{border-radius:10px !important;}',
      'body.__cg-collections .ucp-card__item .poster,body.__cg-collections .ucoll__item .poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.35) !important;}',
      'body.__cg-collections .cdp-vote{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .view-toggle{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .view-toggle__btn.is-active{border-radius:9px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      'body.__cg-collections .lrow{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-collections .lrow .poster{border-radius:12px !important;overflow:hidden !important;}',
      'body.__cg-collections .mpage__chip{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .cm-widget__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .cm-widget__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(var(--cg-a3,103,232,249),.35), rgba(var(--cg-a4,34,211,238),.18)) !important;border:1px solid rgba(var(--cg-a2,165,243,252),.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(var(--cg-a4,34,211,238),.25) !important;}',
      '#__cg_dock{position:fixed;left:12px;right:12px;bottom:max(8px,env(safe-area-inset-bottom));z-index:140;display:flex;justify-content:space-around;align-items:center;border-radius:24px;padding:10px 8px;background:linear-gradient(135deg,rgba(255,255,255,.16),rgba(255,255,255,.06)),rgba(13,17,23,.72);-webkit-backdrop-filter:blur(14px) saturate(170%);backdrop-filter:blur(14px) saturate(170%);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 1px rgba(255,255,255,.35),0 8px 24px rgba(0,0,0,.35);font-family:inherit;}',
      '#__cg_dock .cg2-dockitem{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:9.5px;font-weight:700;color:#8b98a9;text-decoration:none;cursor:pointer;}',
      '#__cg_dock .cg2-dockitem.on{color:#fff;}',
      '#__cg_dock .cg2-dockitem .cg2-ic{width:38px;height:38px;border-radius:14px;display:grid;place-items:center;}',
      '#__cg_dock .cg2-dockitem.on .cg2-ic{background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.38),rgba(var(--cg-a4,34,211,238),.18));border:1px solid rgba(var(--cg-a2,165,243,252),.5);box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 6px 16px rgba(var(--cg-a4,34,211,238),.3);color:rgb(var(--cg-a2,165,243,252));}',
      'body.__cg-dock{padding-bottom:96px !important;}',
      '#__cg_sel{position:fixed;right:12px;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 86px);z-index:141;display:flex;gap:8px;align-items:center;padding:7px;border-radius:999px;background:linear-gradient(135deg,rgba(255,255,255,.16),rgba(255,255,255,.06)),rgba(13,17,23,.78);-webkit-backdrop-filter:blur(14px) saturate(170%);backdrop-filter:blur(14px) saturate(170%);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 1px rgba(255,255,255,.35),0 8px 24px rgba(0,0,0,.35);font-family:inherit;}',
      '#__cg_sel button{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#eaf6ff;border-radius:999px;padding:9px 14px;font:700 12px/1 inherit;cursor:pointer;}',
      '#__cg_sel button.cg-danger{background:rgba(239,68,68,.38);border-color:rgba(248,113,113,.7);color:#fff;}',
      '#__cg_sel button:disabled{opacity:.45;}',
      '#__cg_sel .cg-msg{padding:0 10px;font-size:12px;font-weight:700;color:#eaf6ff;}',
      '.__cg-sel{position:relative !important;outline:3px solid rgb(var(--cg-a4,34,211,238)) !important;outline-offset:-3px !important;border-radius:14px !important;}',
      '.__cg-sel::after{content:"\\2713";position:absolute;top:8px;left:8px;z-index:2147483646;width:28px;height:28px;border-radius:999px;display:grid !important;place-items:center;font-size:16px;font-weight:800;color:#06222b;background:rgb(var(--cg-a3,103,232,249));border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.55);pointer-events:none;}',
      'body.__cg-selmode .hitem__remove{display:none !important;}',
      'body:has(input:focus,textarea:focus) #__cg_dock{display:none;}',
      'body .ubtn--primary{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 20px rgba(var(--cg-a4,34,211,238),.30) !important;}'
    ].join('\n');

    function isHomeRoute() {
      var p = location.pathname || '/';
      return p === '/' || p.indexOf('/home') === 0 || p.indexOf('/browse') === 0;
    }

    function injectGlassCss() {
      if (document.getElementById('__comix_glass_css')) return;
      var parent = document.head || document.documentElement;
      if (!parent) return;
      var style = document.createElement('style');
      style.id = '__comix_glass_css';
      style.textContent = GLASS_CSS;
      parent.appendChild(style);
    }

    function findRingWrapper(textEl) {
      var el = textEl;
      for (var d = 0; d < 4 && el; d++) {
        el = el.parentElement;
        if (!el) break;
        if (el.querySelector && el.querySelector('svg, circle')) {
          try {
            var r = el.getBoundingClientRect();
            if (r.width > 0 && r.width <= 100 && r.height <= 100) return el;
          } catch (e) {}
        }
      }
      return null;
    }

    function tagChipsAndRings() {
      var posters = document.querySelectorAll('.card__poster-wrap');
      var tagged = [];
      function hasTaggedAncestor(el) {
        var p = el.parentElement;
        while (p) {
          if (tagged.indexOf(p) !== -1) return true;
          p = p.parentElement;
        }
        return false;
      }
      var i, j, el, t;
      for (i = 0; i < posters.length; i++) {
        var nodes = posters[i].querySelectorAll('*');
        for (j = 0; j < nodes.length; j++) {
          el = nodes[j];
          if (!el.classList || el.classList.contains('__cg-chip')) continue;
          t = (el.textContent || '').trim();
          if (/^Ch\.\d+(\.\d+)?$/.test(t) && el.children.length <= 2 && !hasTaggedAncestor(el)) {
            el.classList.add('__cg-chip');
            tagged.push(el);
          }
        }
      }
      for (i = 0; i < posters.length; i++) {
        var ringNodes = posters[i].querySelectorAll('*');
        for (j = 0; j < ringNodes.length; j++) {
          el = ringNodes[j];
          t = (el.textContent || '').trim();
          if (!/^\d{1,3}%$/.test(t)) continue;
          var wrap = findRingWrapper(el);
          if (wrap) {
            if (wrap.classList && !wrap.classList.contains('__cg-ringwrap')) {
              wrap.classList.add('__cg-ringwrap');
            }
          } else if (el.classList && !el.classList.contains('__cg-ringtext')) {
            el.classList.add('__cg-ringtext');
          }
        }
      }
    }

    function isReaderRoute() {
      return /^\/title\/[^/]+\/\d+-chapter/.test(location.pathname || '');
    }

    function isTitleRoute() {
      return /^\/title\/[^/]+\/?$/.test(location.pathname || '');
    }

    function isBrowseRoute() {
      return (location.pathname || '').indexOf('/browse') === 0;
    }

    function isProfileRoute() {
      var p = location.pathname || '';
      return /^\/u\/[^/]+\/?$/.test(p) || p === '/user' || p === '/user/';
    }

    function isCommunityRoute() {
      var p = location.pathname || '';
      return p === '/community' || p === '/community/';
    }

    function isCollectionsRoute() {
      return /^\/collections(\/\d+)?\/?$/.test(location.pathname || '');
    }

    function tagCurrentChapterRows() {
      var btns = document.querySelectorAll('.mchap-bookmark[aria-pressed="true"]');
      for (var i = 0; i < btns.length; i++) {
        var li = btns[i].closest ? btns[i].closest('.mchap-item') : null;
        if (li && li.classList && !li.classList.contains('__cg-row-current')) {
          li.classList.add('__cg-row-current');
        }
      }
    }

    var searchUserClosed = false;

    function closeMobileSearch() {
      var c = document.querySelector('.search.is-mobile-open');
      if (!c) return false;
      try {
        var input = c.querySelector('input');
        if (input) {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
          if (setter && setter.set) setter.set.call(input, '');
          else input.value = '';
          input.dispatchEvent(new InputEvent('input', { bubbles: true }));
          if (document.activeElement === input) input.blur();
        }
      } catch (e) {}
      // Close through the site toggle so its own state closes too, not
      // just the CSS class. Its handler listens to mousedown, not click,
      // and removing the CSS class alone desyncs that state.
      var toggle = c.querySelector('.search-toggle');
      if (toggle) {
        try {
          toggle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        } catch (e) {}
      }
      if (c.classList.contains('is-mobile-open')) {
        c.classList.remove('is-mobile-open');
      }
      searchUserClosed = true;
      return true;
    }
    window.__comixCloseMobileSearch = closeMobileSearch;

    function tagProfileMenu() {
      if (document.querySelector('.__cg-profile-menu')) return;
      var candidates = document.querySelectorAll('button, a');
      var signout = null;
      var i;
      for (i = 0; i < candidates.length; i++) {
        if ((candidates[i].textContent || '').trim() === 'Sign out') { signout = candidates[i]; break; }
      }
      if (!signout) {
        var spans = document.querySelectorAll('div, span');
        for (i = 0; i < spans.length; i++) {
          if ((spans[i].textContent || '').trim() === 'Sign out') { signout = spans[i]; break; }
        }
      }
      if (!signout) return;
      var el = signout;
      for (var d = 0; d < 6 && el; d++) {
        el = el.parentElement;
        if (!el || !el.textContent) continue;
        var t = el.textContent;
        if (t.indexOf('My Profile') !== -1 && t.indexOf('Sign out') !== -1) {
          el.classList.add('__cg-profile-menu');
          var soRow = signout.closest ? (signout.closest('button, a') || signout) : signout;
          if (soRow.classList) soRow.classList.add('__cg-signout-row');
          var all = el.querySelectorAll('*');
          for (var j = 0; j < all.length; j++) {
            if (!/^@\S+$/.test((all[j].textContent || '').trim())) continue;
            var head = all[j];
            for (var h = 0; h < 5 && head; h++) {
              head = head.parentElement;
              if (!head || head === el) break;
              var r = head.getBoundingClientRect();
              if (r.height < 90 && r.width > 150 && (head.querySelector('img') || head.querySelector('svg') || head.children.length >= 2)) {
                head.classList.add('__cg-profile-head');
                break;
              }
            }
            break;
          }
          break;
        }
      }
    }

    function tagProfileExtras() {
      function climbTo(el, maxDepth, test) {
        var a = el;
        for (var d = 0; d < maxDepth && a; d++) {
          a = a.parentElement;
          if (!a) return null;
          try { if (test(a)) return a; } catch (e) {}
        }
        return null;
      }
      function ancestorBySize(el, maxDepth, minW, minH, maxH) {
        return climbTo(el, maxDepth, function (a) {
          var r = a.getBoundingClientRect();
          return r.width > minW && r.height >= minH && r.height <= maxH;
        });
      }
      function smallestByTextContains(text, selector) {
        var found = null;
        var foundArea = Infinity;
        var els = document.querySelectorAll(selector);
        for (var i = 0; i < els.length; i++) {
          if ((els[i].textContent || '').indexOf(text) === -1) continue;
          var r = els[i].getBoundingClientRect();
          var area = r.width * r.height;
          if (r.width > 0 && area < foundArea) { found = els[i]; foundArea = area; }
        }
        return found;
      }
      var i, j, nodes, t;
      var switchLabels = ['Edit Profile', 'Read History'];
      for (i = 0; i < switchLabels.length; i++) {
        nodes = document.querySelectorAll('button, a, div, span');
        for (j = 0; j < nodes.length; j++) {
          if ((nodes[j].textContent || '').trim() !== switchLabels[i]) continue;
          var r0 = nodes[j].getBoundingClientRect();
          if (r0.width > 280 && r0.height >= 36 && r0.height <= 80) {
            nodes[j].classList.add('__cg-section-switch');
            continue;
          }
          var bar = ancestorBySize(nodes[j], 4, 280, 36, 80);
          if (bar && bar.classList) bar.classList.add('__cg-section-switch');
        }
      }
      var noteHit = smallestByTextContains('read the comment', 'div, section, p, span, a');
      if (noteHit) {
        var note = climbTo(noteHit, 5, function (a) {
          var r = a.getBoundingClientRect();
          return r.width > 300 && r.height >= 40 && r.height <= 140 && a.querySelector('svg');
        });
        if (note && note.classList) note.classList.add('__cg-note-bar');
      }
      var textareas = document.querySelectorAll('textarea');
      for (i = 0; i < textareas.length; i++) {
        if ((textareas[i].placeholder || '').indexOf('Write something on') !== 0) continue;
        var comp = climbTo(textareas[i], 4, function (a) {
          return a.getBoundingClientRect().width > 250;
        });
        if (comp && comp.classList) comp.classList.add('__cg-composer');
        break;
      }
      var emptyHit = smallestByTextContains('No comments yet', 'div, p, section, span');
      if (emptyHit) {
        var empty = ancestorBySize(emptyHit, 5, 300, 50, 220);
        if (empty && empty.classList) empty.classList.add('__cg-empty');
      }
      var formHit = smallestByTextContains('animated too', 'div, section, form, p, span');
      if (formHit) {
        var card = climbTo(formHit, 8, function (a) {
          var tt = a.textContent || '';
          return tt.indexOf('animated too') !== -1 && tt.indexOf('Banner') !== -1 && a.getBoundingClientRect().width > 300;
        });
        if (card && card.classList) card.classList.add('__cg-form-card');
      }
      nodes = document.querySelectorAll('span, div');
      for (i = 0; i < nodes.length; i++) {
        t = (nodes[i].textContent || '').trim();
        if (!/^\d[\d,]*\s*\/\s*\d[\d,]*$/.test(t)) continue;
        var row = ancestorBySize(nodes[i], 6, 280, 60, 170);
        if (row && row.classList) row.classList.add('__cg-hist-row');
      }
      nodes = document.querySelectorAll('span, div');
      for (i = 0; i < nodes.length; i++) {
        t = (nodes[i].textContent || '').trim();
        if (!/^\d{1,3}%$/.test(t)) continue;
        var wrap = findRingWrapper(nodes[i]);
        if (wrap && wrap.classList) wrap.classList.add('__cg-ringwrap');
      }
    }

    // Persistent bottom dock on the main in-place pages (the home overlay has its own).
    function syncDock(show, holding) {
      var d = document.getElementById('__cg_dock');
      if (!show) {
        if (!holding) { document.body.classList.remove('__cg-dock'); if (d) d.remove(); }
        return;
      }
      document.body.classList.add('__cg-dock');
      var active = isBrowseRoute() ? '/browse' : isCommunityRoute() ? '/community' : isProfileRoute() ? '/user' : '';
      if (d && d.getAttribute('data-active') === active) return;
      var n = buildDock(active);
      n.id = '__cg_dock';
      n.setAttribute('data-active', active);
      if (d) d.replaceWith(n); else document.body.appendChild(n);
    }

    // Cheap and idempotent: runs synchronously on navigation so the glass CSS for the
    // new route is active in the same frame it renders (no stock-style flash).
    // The previous route's classes are kept until its page unmounts, otherwise the
    // old page would flash its stock look while React is still rendering the new one.
    var routeKey = null, holdProbe = null, holdUntil = 0, holdTimer = null;
    function syncRouteClasses() {
      if (!document.body) return;
      var key = location.pathname;
      if (routeKey !== null && key !== routeKey) {
        holdProbe = document.querySelector('#app-root main > *');
        holdUntil = Date.now() + 1500;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(syncRouteClasses, 1550);
      }
      routeKey = key;
      var holding = !!holdProbe && holdProbe.isConnected && Date.now() < holdUntil;
      if (!holding) holdProbe = null;
      var home = isHomeRoute();
      var browse = isBrowseRoute();
      var community = isCommunityRoute();
      var profile = isProfileRoute();
      var collections = isCollectionsRoute();
      var global = home || isTitleRoute() || browse || community || profile || collections;
      var cl = document.body.classList;
      [['__cg-ui', home], ['__cg-reader', isReaderRoute()], ['__cg-title', isTitleRoute()],
       ['__cg-browse', browse], ['__cg-community', community], ['__cg-collections', collections],
       ['__cg-global', global], ['__cg-profile', profile]].forEach(function (c) {
        if (c[1]) cl.add(c[0]); else if (!holding) cl.remove(c[0]);
      });
      syncDock(browse || community || profile || collections, holding);
      injectGlassCss();
      return global;
    }

    // Select mode on the profile History tab: picks cards and drives the site's own
    // "Remove from history" buttons one by one (no API calls of our own).
    // Selection lives in a persistent set keyed by title href, because the site
    // re-renders history cards and wipes classes we add to its DOM.
    var selMode = false, selBusy = false, selMsg = '', selArmed = false, selKey = '', armTimer = null;
    var selHrefs = {};
    var REMOVE_SEL = 'button[aria-label="Remove from history"]';
    function isHistoryTab() {
      return (location.pathname || '').replace(/\/$/, '') === '/user' && /(^|[?&])tab=history(&|$)/.test(location.search);
    }
    function histCardOf(btn) {
      var e = btn;
      while (e && e.parentElement && !(e.matches && e.matches('a[href^="/title/"]')) && !e.querySelector('a[href^="/title/"]')) e = e.parentElement;
      return (e && e.nodeType === 1) ? e : null;
    }
    function histHrefOf(card) {
      if (!card) return null;
      var a = card.matches && card.matches('a[href^="/title/"]') ? card : card.querySelector('a[href^="/title/"]');
      return a ? a.getAttribute('href') : null;
    }
    function histItems() {
      var out = [], btns = document.querySelectorAll('#app-root ' + REMOVE_SEL);
      for (var i = 0; i < btns.length; i++) {
        var e = histCardOf(btns[i]);
        if (e && out.indexOf(e) < 0) out.push(e);
      }
      return out;
    }
    function selected() { return document.querySelectorAll('#app-root .__cg-sel'); }
    function selCount() {
      var n = 0;
      for (var k in selHrefs) if (Object.prototype.hasOwnProperty.call(selHrefs, k) && selHrefs[k]) n++;
      return n;
    }
    function applySelClasses() {
      var items = histItems();
      for (var i = 0; i < items.length; i++) {
        var href = histHrefOf(items[i]);
        var on = !!(href && selHrefs[href]);
        if (on) items[i].classList.add('__cg-sel'); else items[i].classList.remove('__cg-sel');
      }
    }
    function exitSel() {
      selMode = false; selArmed = false; clearTimeout(armTimer);
      selHrefs = {};
      var sel = selected();
      for (var i = 0; i < sel.length; i++) sel[i].classList.remove('__cg-sel');
      document.body.classList.remove('__cg-selmode');
    }
    function selBtn(label, cls, fn, disabled) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      if (cls) b.className = cls;
      if (disabled) b.disabled = true;
      b.addEventListener('click', fn);
      return b;
    }
    function renderSel() {
      var bar = document.getElementById('__cg_sel');
      if (!document.body || !isHistoryTab()) {
        if (bar) bar.remove();
        if (selMode) exitSel();
        return;
      }
      if (selMode) { try { applySelClasses(); } catch (e) {} }
      var present = histItems(), presentHrefs = {};
      for (var pi = 0; pi < present.length; pi++) { var ph = histHrefOf(present[pi]); if (ph) presentHrefs[ph] = true; }
      var n = 0;
      for (var hk in selHrefs) if (Object.prototype.hasOwnProperty.call(selHrefs, hk) && selHrefs[hk] && presentHrefs[hk]) n++;
      var key = [selMode, n, selBusy, selArmed, selMsg].join('|');
      if (bar && key === selKey) return;
      selKey = key;
      if (!bar) { bar = document.createElement('div'); bar.id = '__cg_sel'; document.body.appendChild(bar); }
      bar.textContent = '';
      if (selMsg) {
        var m = document.createElement('span'); m.className = 'cg-msg'; m.textContent = selMsg; bar.appendChild(m);
      } else if (!selMode) {
        bar.appendChild(selBtn('Select', '', function () {
          if (!histItems().length) return;
          selMode = true; document.body.classList.add('__cg-selmode'); renderSel();
        }));
      } else {
        bar.appendChild(selBtn('Cancel', '', function () { exitSel(); renderSel(); }, selBusy));
        bar.appendChild(selBtn('All', '', function () {
          var items = histItems();
          var allOn = items.length > 0;
          for (var ai = 0; ai < items.length; ai++) { var ah = histHrefOf(items[ai]); if (!ah || !selHrefs[ah]) { allOn = false; break; } }
          selHrefs = {};
          if (!allOn) for (var aj = 0; aj < items.length; aj++) { var bh = histHrefOf(items[aj]); if (bh) selHrefs[bh] = true; }
          applySelClasses();
          selArmed = false; renderSel();
        }, selBusy));
        bar.appendChild(selBtn(selBusy ? 'Removing...' : selArmed ? 'Tap again: remove ' + n : 'Remove (' + n + ')', 'cg-danger', function () {
          if (!selArmed) {
            selArmed = true; clearTimeout(armTimer);
            armTimer = setTimeout(function () { selArmed = false; renderSel(); }, 4000);
            renderSel();
            return;
          }
          removeSelected();
        }, n === 0 || selBusy));
      }
    }
    function removeSelected() {
      var items = histItems().filter(function (c) { var h = histHrefOf(c); return h && selHrefs[h]; });
      var total = items.length, done = 0, i = 0;
      selBusy = true; selArmed = false; renderSel();
      (function next() {
        if (i >= items.length) {
          selBusy = false; exitSel();
          selMsg = 'Removed ' + done + ' of ' + total; renderSel();
          setTimeout(function () { selMsg = ''; renderSel(); }, 2500);
          return;
        }
        var it = items[i++], b = it.isConnected && it.querySelector(REMOVE_SEL);
        if (!b) { setTimeout(next, 0); return; }
        b.click();
        // the site removes the card optimistically; a card that is still there means it failed
        setTimeout(function () { if (!it.isConnected) done++; setTimeout(next, 150); }, 450);
      })();
    }
    document.addEventListener('click', function (e) {
      if (!selMode || selBusy) return;
      var t = e.target;
      if (!t || !t.closest || t.closest('#__cg_sel')) return;
      var removeBtn = t.closest(REMOVE_SEL);
      var items = histItems(), hit = null;
      if (removeBtn) hit = histCardOf(removeBtn);
      if (!hit) for (var i = 0; i < items.length; i++) if (items[i].contains(t)) { hit = items[i]; break; }
      if (!hit) return;
      var href = histHrefOf(hit);
      if (!href) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (selHrefs[href]) delete selHrefs[href]; else selHrefs[href] = true;
      applySelClasses();
      selArmed = false; renderSel();
    }, true);

    function syncGlassUI() {
      if (!document.body) return;
      var global = syncRouteClasses();
      var home = isHomeRoute();
      var title = isTitleRoute();
      var profile = isProfileRoute();
      if (searchUserClosed) {
        var sc = document.querySelector('.search.is-mobile-open');
        if (sc) sc.classList.remove('is-mobile-open');
      }
      try { renderSel(); } catch (e) {}
      try { tagTopLogo(); } catch (e) {}
      if (global) tagProfileMenu();
      if (profile) tagProfileExtras();
      if (home) tagChipsAndRings();
      if (title) tagCurrentChapterRows();
    }

    var uiPending = false, lastSync = 0;
    function runSync() {
      uiPending = false;
      lastSync = Date.now();
      try { applyAccent(); } catch (e) {}
      try { syncGlassUI(); } catch (e) {}
    }
    // Leading edge on the next frame (before paint), then at most one run per 100 ms.
    function scheduleGlassSync() {
      if (uiPending) return;
      uiPending = true;
      var wait = 100 - (Date.now() - lastSync);
      if (wait > 0) setTimeout(runSync, wait); else requestAnimationFrame(runSync);
    }

    ['pushState', 'replaceState'].forEach(function (k) {
      var orig = history[k];
      history[k] = function () {
        var r = orig.apply(this, arguments);
        try { syncRouteClasses(); } catch (e) {}
        scheduleGlassSync();
        return r;
      };
    });

    function startGlassObserver() {
      var root = document.documentElement;
      if (!root) {
        setTimeout(startGlassObserver, 0);
        return;
      }
      var mo = new MutationObserver(function () {
        try { syncRouteClasses(); } catch (e) {}
        scheduleGlassSync();
      });
      mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      new MutationObserver(function () { try { applyAccent(); } catch (e) {} })
        .observe(root, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
      try { syncGlassUI(); } catch (e) {}
    }

    window.addEventListener('popstate', function () {
      try { syncRouteClasses(); } catch (e) {}
      scheduleGlassSync();
    });
    document.addEventListener('click', function (e) {
      try {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('.search-toggle')) {
          searchUserClosed = false;
          return;
        }
        if (t.closest('.search__close')) {
          closeMobileSearch();
          return;
        }
        var open = document.querySelector('.search.is-mobile-open');
        if (open && t === open) closeMobileSearch();
      } catch (err) {}
    }, true);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', scheduleGlassSync);
    }
    startGlassObserver();
  }

  /*
   * Home redesign prototype (path A): scrape the rendered home DOM of the
   * site itself and re-render it in our own layout over it. The site stays
   * the fallback: if no section data shows up, the overlay tears itself
   * down and shows the original home untouched.
   */
  function initHomeRedesign() {
    function isHome2Route() {
      var p = location.pathname || '';
      return p === '/' || p === '/home' || p === '/home/';
    }

    var CSS2 = [
      '#__cg_home2{position:fixed;inset:0;z-index:150;overflow-y:auto;-webkit-overflow-scrolling:touch;background:radial-gradient(420px 260px at -60px -40px,rgba(168,85,247,.28),transparent 65%),radial-gradient(420px 280px at 105% 0%,rgba(var(--cg-a4,34,211,238),.20),transparent 65%),radial-gradient(500px 340px at 50% 108%,rgba(var(--cg-a4,34,211,238),.10),transparent 65%),rgb(var(--cg-bg,10 13 18));color:#eef4ff;font-family:-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;padding:18px 16px 20px;}',
      'html.__cg-home2-on,html.__cg-home2-on body{background:rgb(var(--cg-bg,10 13 18)) !important;}',
      'html.__cg-home2-on #app-root{display:none !important;}',
      'body.__cg-home2-lock{overflow:hidden !important;}',
      '#__cg_home2 .cg2-glass{background:linear-gradient(135deg,rgba(255,255,255,.16),rgba(255,255,255,.06)),rgba(13,17,23,.55);-webkit-backdrop-filter:blur(14px) saturate(170%);backdrop-filter:blur(14px) saturate(170%);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 1px rgba(255,255,255,.35),0 8px 24px rgba(0,0,0,.35);}',
      '#__cg_home2 .cg2-head{display:flex;align-items:center;gap:10px;margin-bottom:14px;}',
      '#__cg_home2 .cg2-mark{width:60px;height:46px;flex:none;object-fit:contain;filter:hue-rotate(var(--cg-hue,0deg)) drop-shadow(0 4px 10px rgba(var(--cg-a4,34,211,238),.35));}',
      '#__cg_home2 .cg2-searchpill{flex:1;height:38px;border-radius:999px;display:flex;align-items:center;gap:8px;padding:0 14px;color:#93a3b8;font-size:13px;cursor:pointer;}',
      '#__cg_home2 .cg2-iconbtn{width:38px;height:38px;flex:none;border-radius:999px;display:grid;place-items:center;color:#dbeafe;position:relative;cursor:pointer;}',
      '#__cg_home2 .cg2-dot{position:absolute;top:8px;right:9px;width:8px;height:8px;border-radius:999px;background:rgb(var(--cg-a4,34,211,238));box-shadow:0 0 8px rgba(var(--cg-a4,34,211,238),.9);border:1.5px solid rgb(var(--cg-bg,10 13 18));}',
      '#__cg_home2 .cg2-avatar{width:38px;height:38px;flex:none;border-radius:999px;display:grid;place-items:center;font-weight:800;font-size:14px;color:#fff;background:linear-gradient(145deg,#b91c1c,#7f1d1d);border:1px solid rgba(255,255,255,.35);box-shadow:inset 0 1px 1px rgba(255,255,255,.4);overflow:hidden;cursor:pointer;}',
      '#__cg_home2 .cg2-avatar img{width:100%;height:100%;object-fit:cover;}',
      '#__cg_home2 .cg2-annwrap{margin-bottom:14px;}',
      '#__cg_home2 .cg2-annhead{display:flex;align-items:center;justify-content:space-between;margin:0 2px 8px;}',
      '#__cg_home2 .cg2-anntitle{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:800;letter-spacing:.12em;color:#94a3b8;text-transform:uppercase;}',
      '#__cg_home2 .cg2-anndism{font-size:11.5px;font-weight:700;color:#64748b;cursor:pointer;padding:4px 8px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);}',
      '#__cg_home2 .cg2-annlist{display:flex;flex-direction:column;gap:8px;}',
      '#__cg_home2 .cg2-annitem{display:flex;gap:10px;align-items:flex-start;border-radius:16px;padding:11px 12px;font-size:12.5px;line-height:1.5;color:#d6deea;position:relative;overflow:hidden;}',
      '#__cg_home2 .cg2-annitem::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:2.5px;border-radius:999px;background:var(--cg2-acc,rgba(255,255,255,.25));}',
      '#__cg_home2 .cg2-annic{width:28px;height:28px;flex:none;border-radius:9px;display:grid;place-items:center;color:#fff;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.14);}',
      '#__cg_home2 .cg2-annic svg{width:14px;height:14px;}',
      '#__cg_home2 .cg2-annic.fix{background:linear-gradient(135deg,rgba(34,197,94,.35),rgba(34,197,94,.12));border-color:rgba(74,222,128,.35);color:#86efac;}',
      '#__cg_home2 .cg2-annic.info{background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.35),rgba(var(--cg-a4,34,211,238),.14));border-color:rgba(var(--cg-a2,165,243,252),.35);color:rgb(var(--cg-a2,165,243,252));}',
      '#__cg_home2 .cg2-annic.warn{background:linear-gradient(135deg,rgba(251,191,36,.32),rgba(251,191,36,.10));border-color:rgba(251,191,36,.35);color:#fde68a;}',
      '#__cg_home2 .cg2-annic.sync{background:linear-gradient(135deg,rgba(168,85,247,.35),rgba(168,85,247,.12));border-color:rgba(168,85,247,.35);color:#d8b4fe;}',
      '#__cg_home2 .cg2-annbody{flex:1;min-width:0;}',
      '#__cg_home2 .cg2-anntext{word-break:break-word;}',
      '#__cg_home2 .cg2-anntext b{color:rgb(var(--cg-a2,165,243,252));font-weight:800;}',
      '#__cg_home2 .cg2-anntext .cg2-link{color:rgb(var(--cg-a3,103,232,249));font-weight:700;text-decoration:none;border-bottom:1px dashed rgba(var(--cg-a3,103,232,249),.45);cursor:pointer;}',
      '#__cg_home2 .cg2-annx{flex:none;width:22px;height:22px;border-radius:999px;display:grid;place-items:center;font-size:13px;color:#64748b;cursor:pointer;margin-left:4px;}',
      '#__cg_home2 .cg2-annx:hover{color:#cbd5e1;background:rgba(255,255,255,.10);}',
      '#__cg_home2 .cg2-annmore{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:6px;padding:8px;border-radius:12px;font-size:12px;font-weight:700;color:#94a3b8;cursor:pointer;background:rgba(255,255,255,.06);border:1px dashed rgba(255,255,255,.12);}',
      '#__cg_home2 .cg2-searchsheet{display:none;margin-bottom:14px;border-radius:18px;padding:12px;}',
      '#__cg_home2 .cg2-searchsheet.open{display:block;}',
      '#__cg_home2 .cg2-searchform{display:flex;gap:8px;}',
      '#__cg_home2 .cg2-searchinput{flex:1;min-width:0;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(10,12,16,.55);color:#fff;font-size:14px;padding:0 12px;outline:none;}',
      '#__cg_home2 .cg2-searchgo{flex:none;height:40px;padding:0 16px;border-radius:12px;border:1px solid rgba(var(--cg-a2,165,243,252),.5);background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.38),rgba(var(--cg-a4,34,211,238),.20));color:#fff;font-weight:800;font-size:13px;cursor:pointer;}',
      '#__cg_home2 .cg2-sres{margin-top:10px;}',
      '#__cg_home2 .cg2-sres:empty{display:none;}',
      '#__cg_home2 .cg2-sritem{display:flex;align-items:center;gap:10px;padding:8px;border-radius:12px;text-decoration:none;color:#eef4ff;}',
      '#__cg_home2 .cg2-sritem:hover{background:rgba(255,255,255,.08);}',
      '#__cg_home2 .cg2-srthumb{width:34px;height:46px;flex:none;border-radius:8px;border:1px solid rgba(255,255,255,.28);box-shadow:0 4px 10px rgba(0,0,0,.35);object-fit:cover;background:#1e293b;}',
      '#__cg_home2 .cg2-sravatar{width:34px;height:34px;border-radius:999px;}',
      '#__cg_home2 .cg2-srbody{flex:1;min-width:0;}',
      '#__cg_home2 .cg2-srtitle{font-size:13px;font-weight:700;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '#__cg_home2 .cg2-srsub{font-size:10.5px;color:#8b98a9;margin-top:2px;text-transform:uppercase;letter-spacing:.04em;}',
      '#__cg_home2 .cg2-srmeta{flex:none;font-size:11px;font-weight:700;color:rgb(var(--cg-a2,165,243,252));}',
      '#__cg_home2 .cg2-srstatus{padding:10px 4px 2px;font-size:12px;color:#94a3b8;text-align:center;}',
      '#__cg_home2 .cg2-srmore{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:6px;padding:9px;border-radius:12px;font-size:12px;font-weight:700;color:#dbeafe;text-decoration:none;background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.28),rgba(var(--cg-a4,34,211,238),.14)),rgba(10,12,16,.35);border:1px solid rgba(var(--cg-a2,165,243,252),.35);cursor:pointer;}',
      '#__cg_home2 .cg2-hero{position:relative;display:block;border-radius:22px;overflow:hidden;height:196px;margin-bottom:14px;border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 16px 36px rgba(0,0,0,.45);text-decoration:none;color:#fff;background:linear-gradient(140deg,rgb(var(--cg-g1,34,211,238)),rgb(var(--cg-g2,34,211,238)) 70%,rgb(var(--cg-g3,34,211,238)) 115%);}',
      '#__cg_home2 .cg2-hero img.cg2-heroimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center top;}',
      '#__cg_home2 .cg2-heroshade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,13,18,.05),rgba(10,13,18,.45) 70%,rgba(10,13,18,.72));}',
      '#__cg_home2 .cg2-herobadge{position:absolute;top:12px;left:12px;padding:5px 10px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.12em;color:rgb(var(--cg-a2,165,243,252));}',
      '#__cg_home2 .cg2-herobottom{position:absolute;left:12px;right:12px;bottom:12px;border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:12px;}',
      '#__cg_home2 .cg2-herotitle{font-size:16px;font-weight:800;line-height:1.25;}',
      '#__cg_home2 .cg2-herometa{font-size:11.5px;color:#a9bacd;margin-top:3px;}',
      '#__cg_home2 .cg2-track{height:5px;border-radius:999px;background:rgba(255,255,255,.18);margin-top:8px;overflow:hidden;}',
      '#__cg_home2 .cg2-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,rgb(var(--cg-a4,34,211,238)),rgb(var(--cg-a2,165,243,252)));box-shadow:0 0 10px rgba(var(--cg-a4,34,211,238),.8);}',
      '#__cg_home2 .cg2-resume{flex:none;display:flex;align-items:center;gap:6px;padding:10px 14px;border-radius:999px;font-size:12.5px;font-weight:800;color:#06202a;background:linear-gradient(135deg,rgba(var(--cg-a2,165,243,252),.95),rgba(var(--cg-a4,34,211,238),.85));border:1px solid rgba(255,255,255,.6);box-shadow:inset 0 1px 1px rgba(255,255,255,.7),0 8px 20px rgba(var(--cg-a4,34,211,238),.4);}',
      '#__cg_home2 .cg2-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;margin-bottom:12px;scrollbar-width:none;}',
      '#__cg_home2 .cg2-chips::-webkit-scrollbar{display:none;}',
      '#__cg_home2 .cg2-chip{flex:none;display:flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;font-size:12.5px;font-weight:700;color:#c7d5e8;text-decoration:none;}',
      '#__cg_home2 .cg2-chip.on{color:#fff;background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.38),rgba(var(--cg-a4,34,211,238),.20)),rgba(10,12,16,.45);border:1px solid rgba(var(--cg-a2,165,243,252),.5);box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 6px 18px rgba(var(--cg-a4,34,211,238),.3);}',
      '#__cg_home2 .cg2-sechead{display:flex;align-items:baseline;justify-content:space-between;margin:6px 2px 10px;}',
      '#__cg_home2 .cg2-sechead h2{font-size:17px;font-weight:800;letter-spacing:-.01em;}',
      '#__cg_home2 .cg2-seeall{font-size:12px;font-weight:700;color:rgb(var(--cg-a3,103,232,249));text-decoration:none;}',
      '#__cg_home2 .cg2-rail{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none;}',
      '#__cg_home2 .cg2-rail::-webkit-scrollbar{display:none;}',
      '#__cg_home2 .cg2-card{flex:none;width:124px;text-decoration:none;color:#eef4ff;}',
      '#__cg_home2 .cg2-cover{position:relative;width:124px;height:164px;border-radius:14px;overflow:hidden;border:1px solid rgba(255,255,255,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 10px 22px rgba(0,0,0,.4);background:linear-gradient(150deg,#334155,#0f172a);}',
      '#__cg_home2 .cg2-cover img{width:100%;height:100%;object-fit:cover;display:block;}',
      '#__cg_home2 .cg2-cover .cg2-initial{position:absolute;left:10px;bottom:34px;font-size:44px;font-weight:900;font-style:italic;color:rgba(255,255,255,.35);line-height:1;}',
      '#__cg_home2 .cg2-cover .cg2-chap{position:absolute;left:8px;bottom:8px;padding:4px 9px;border-radius:999px;font-size:10.5px;font-weight:800;color:#fff;background:linear-gradient(135deg,rgba(255,255,255,.22),rgba(255,255,255,.08)),rgba(8,10,14,.42);border:1px solid rgba(255,255,255,.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:inset 0 1px 1px rgba(255,255,255,.5);}',
      '#__cg_home2 .cg2-cover .cg2-prog{position:absolute;right:8px;bottom:8px;width:32px;height:32px;border-radius:999px;display:grid;place-items:center;font-size:9px;font-weight:800;color:#fff;background:rgba(8,10,14,.45);border:1px solid rgba(255,255,255,.4);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);}',
      '#__cg_home2 .cg2-card .cg2-t{font-size:12.5px;font-weight:700;line-height:1.35;margin-top:8px;height:34px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}',
      '#__cg_home2 .cg2-card .cg2-m{font-size:10.5px;color:#8b98a9;margin-top:3px;}',
      '#__cg_home2 .cg2-rankrow{display:flex;align-items:center;gap:12px;padding:9px 10px;border-radius:16px;margin-bottom:8px;text-decoration:none;color:#eef4ff;}',
      '#__cg_home2 .cg2-ranknum{width:30px;flex:none;text-align:center;font-size:24px;font-weight:900;font-style:italic;color:transparent;-webkit-text-stroke:1.5px rgba(var(--cg-a3,103,232,249),.75);}',
      '#__cg_home2 .cg2-rankrow:first-of-type .cg2-ranknum{color:rgb(var(--cg-a4,34,211,238));-webkit-text-stroke:0;text-shadow:0 0 18px rgba(var(--cg-a4,34,211,238),.6);}',
      '#__cg_home2 .cg2-thumb{width:42px;height:56px;flex:none;border-radius:10px;border:1px solid rgba(255,255,255,.28);box-shadow:0 6px 14px rgba(0,0,0,.35);object-fit:cover;background:#1e293b;}',
      '#__cg_home2 .cg2-rankrow .cg2-t{font-size:13.5px;font-weight:750;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}',
      '#__cg_home2 .cg2-rankrow .cg2-m{font-size:11px;color:#8b98a9;margin-top:2px;}',
      '#__cg_home2 .cg2-chev{margin-left:auto;flex:none;color:rgb(var(--cg-a3,103,232,249));font-size:18px;font-weight:800;}',
      '#__cg_home2 .cg2-collrow{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none;}',
      '#__cg_home2 .cg2-collrow::-webkit-scrollbar{display:none;}',
      '#__cg_home2 .cg2-coll{flex:none;width:220px;border-radius:18px;padding:12px;text-decoration:none;color:#eef4ff;}',
      '#__cg_home2 .cg2-coll .cg2-thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:9px;}',
      '#__cg_home2 .cg2-coll .cg2-thumbs img{width:100%;height:74px;object-fit:cover;border-radius:9px;border:1px solid rgba(255,255,255,.25);display:block;background:#1e293b;}',
      '#__cg_home2 .cg2-coll .cg2-t{font-size:13.5px;font-weight:800;line-height:1.3;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}',
      '#__cg_home2 .cg2-coll .cg2-m{font-size:11px;color:#8b98a9;margin-top:3px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}',
      '#__cg_home2 .cg2-dock{display:flex;justify-content:space-around;align-items:center;border-radius:24px;padding:10px 8px;margin-top:16px;position:sticky;bottom:6px;}',
      '#__cg_home2 .cg2-dockitem{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:9.5px;font-weight:700;color:#8b98a9;text-decoration:none;cursor:pointer;}',
      '#__cg_home2 .cg2-dockitem.on{color:#fff;}',
      '#__cg_home2 .cg2-dockitem .cg2-ic{width:38px;height:38px;border-radius:14px;display:grid;place-items:center;}',
      '#__cg_home2 .cg2-dockitem.on .cg2-ic{background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.38),rgba(var(--cg-a4,34,211,238),.18));border:1px solid rgba(var(--cg-a2,165,243,252),.5);box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 6px 16px rgba(var(--cg-a4,34,211,238),.3);color:rgb(var(--cg-a2,165,243,252));}',
      '#__cg_home2 .cg2-login{flex:none;height:38px;padding:0 16px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;letter-spacing:.02em;color:#fff;cursor:pointer;background:linear-gradient(135deg,rgba(var(--cg-a3,103,232,249),.45),rgba(var(--cg-a4,34,211,238),.24)),rgba(13,17,23,.55);border:1px solid rgba(var(--cg-a2,165,243,252),.55);box-shadow:inset 0 1px 1px rgba(255,255,255,.55),0 8px 20px rgba(var(--cg-a4,34,211,238),.30);}',
      '#__cg_home2 .cg2-skel{border-radius:18px;margin-bottom:14px;background:linear-gradient(110deg,rgba(255,255,255,.06),rgba(255,255,255,.13),rgba(255,255,255,.06));background-size:200% 100%;animation:cg2pulse 1.2s infinite linear;}',
      '@keyframes cg2pulse{to{background-position:-200% 0;}}'
    ].join('\n');

    var overlay = null;
    var tries = 0;
    var shownTries = 0;
    // the machine lives for the whole page: the app may load on any route and reach home via SPA
    var state = isHome2Route() ? 'seeking' : 'away';
    var poll = null;
    var lastSig = '';

    function txt(el) { return el ? (el.textContent || '').trim().replace(/\s+/g, ' ') : ''; }
    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }
    function svg(paths, size) {
      var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('width', size || 16); s.setAttribute('height', size || 16);
      s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none');
      s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.1');
      s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
      s.innerHTML = paths;
      return s;
    }

    // runs at document start, before body exists, so the stock home never paints
    function earlyHide() {
      if (!document.documentElement) return false;
      if (!document.getElementById('__cg_home2_css')) {
        var st = document.createElement('style');
        st.id = '__cg_home2_css';
        st.textContent = CSS2;
        (document.head || document.documentElement).appendChild(st);
      }
      document.documentElement.classList.add('__cg-home2-on');
      return true;
    }

    var siteSearchHideCss = '#app-root{visibility:hidden !important;}.search-pop,.search__backdrop{display:none !important;}';
    function setSiteSearchUiHidden(hidden) {
      try {
        var ex = document.getElementById('__cg_site_search_hide');
        if (hidden) {
          if (!ex) {
            ex = document.createElement('style');
            ex.id = '__cg_site_search_hide';
            ex.textContent = siteSearchHideCss;
            (document.head || document.documentElement).appendChild(ex);
          }
        } else if (ex && ex.parentNode) {
          ex.parentNode.removeChild(ex);
        }
      } catch (e) {}
    }

    function hideOverlay() {
      setSiteSearchUiHidden(false);
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      overlay = null;
      document.documentElement.classList.remove('__cg-home2-on');
      if (document.body) document.body.classList.remove('__cg-home2-lock');
    }

    function ensureShell() {
      if (overlay) {
        if (!overlay.isConnected && document.body) document.body.appendChild(overlay);
        return true;
      }
      if (!document.body) return false;
      earlyHide();
      document.body.classList.add('__cg-home2-lock');
      overlay = el('div', '');
      overlay.id = '__cg_home2';
      var sk1 = el('div', 'cg2-skel'); sk1.style.height = '52px';
      var sk2 = el('div', 'cg2-skel'); sk2.style.height = '196px';
      var sk3 = el('div', 'cg2-skel'); sk3.style.height = '220px'; sk3.style.marginBottom = '0';
      overlay.appendChild(sk1); overlay.appendChild(sk2); overlay.appendChild(sk3);
      document.body.appendChild(overlay);
      overlay.scrollTop = 0;
      return true;
    }

    function cardData(card) {
      var a = (card.tagName === 'A' && (card.getAttribute('href') || '').indexOf('/title/') === 0)
        ? card
        : card.querySelector('a[href^="/title/"]');
      if (!a) return null;
      var href = a.getAttribute('href');
      if (!href || href.indexOf('/title/') !== 0) return null;
      var img = card.querySelector('img');
      var title = txt(card.querySelector('.card__title')) || a.getAttribute('aria-label') || (img ? (img.alt || '') : '');
      if (!title) return null;
      var rankEl = card.querySelector('.card__rank');
      if (!rankEl && card.closest) {
        var slide = card.closest('.swiper-slide');
        if (slide) rankEl = slide.querySelector('.card__rank');
      }
      var progEl = card.querySelector('.card__progress');
      var pct = '';
      if (progEl) {
        var pt = txt(progEl.querySelector('.card__progress__text'));
        pct = pt || (progEl.getAttribute('aria-label') || '').replace(/\s*read\s*$/, '');
      }
      var badgeEl = card.querySelector('.card__reading-badge') || card.querySelector('.poster__chapter');
      return {
        href: href, title: title, img: img ? img.getAttribute('src') : null,
        badge: txt(badgeEl), ch: txt(card.querySelector('.card__ch')),
        time: txt(card.querySelector('.card__time')), pct: pct,
        rank: txt(rankEl).replace('#', '')
      };
    }

    function sectionCards(sec) {
      var seen = {}, out = [];
      var cards = sec.querySelectorAll('.card');
      for (var i = 0; i < cards.length; i++) {
        var d = cardData(cards[i]);
        if (d && !seen[d.href]) { seen[d.href] = 1; out.push(d); }
      }
      return out;
    }

    function scrapeCollections(sec) {
      var out = [];
      var cards = sec.querySelectorAll('.ucp-card,.hcoll-card,.ucoll');
      for (var i = 0; i < cards.length && out.length < 8; i++) {
        var card = cards[i];
        var a = (card.tagName === 'A' && (card.getAttribute('href') || '').indexOf('/collections/') === 0)
          ? card
          : card.querySelector('a[href^="/collections/"]');
        if (!a) continue;
        var nameEl = card.querySelector('.ucp-card__name,.hcoll-card__name,.ucoll__name');
        var name = txt(nameEl) || txt(a);
        if (!name) continue;
        var thumbs = [], seenImg = {};
        var imgs = card.querySelectorAll('img');
        for (var j = 0; j < imgs.length && thumbs.length < 3; j++) {
          var src = imgs[j].getAttribute('src');
          if (src && !seenImg[src]) { seenImg[src] = 1; thumbs.push(src); }
        }
        var metaEl = card.querySelector('.ucp-card__meta,.hcoll-card__meta,.ucoll__stats');
        out.push({
          href: a.getAttribute('href'), name: name, thumbs: thumbs,
          meta: metaEl ? ((metaEl.innerText || txt(metaEl)).trim().replace(/\s+/g, ' ')) : ''
        });
      }
      return out;
    }

    var AGO_UNIT = { s: 1 / 60, m: 1, h: 60, d: 1440, w: 10080, mo: 43200, y: 525600 };
    function agoMinutes(t) {
      var m = /(\d+)\s*(mo|s|m|h|d|w|y)\b/i.exec(t || '');
      if (/just now|moments? ago/i.test(t || '')) return 0;
      return m ? parseInt(m[1], 10) * AGO_UNIT[m[2].toLowerCase()] : Infinity;
    }

    function scrape() {
      var data = { history: null, historyAll: [], newCh: [], popular: [], latest: [], follows: [], collections: [] };
      var secs = document.querySelectorAll('section');
      for (var i = 0; i < secs.length; i++) {
        var head = txt(secs[i].querySelector('h2,h3'));
        if (/Reading History/i.test(head)) {
          var cards = sectionCards(secs[i]);
          data.historyAll = cards;
          // most recently read wins; a freshly opened title has no progress bar yet
          var bestAgo = Infinity;
          for (var j = 0; j < cards.length; j++) {
            var ago = agoMinutes(cards[j].time);
            if (ago < bestAgo) { bestAgo = ago; data.history = cards[j]; }
          }
          if (!data.history && cards.length) data.history = cards[0];
        } else if (/New Chapters/i.test(head)) {
          data.newCh = sectionCards(secs[i]);
        } else if (/Popular/i.test(head)) {
          data.popular = sectionCards(secs[i]);
        } else if (/Latest Updates/i.test(head)) {
          data.latest = sectionCards(secs[i]);
        } else if (/Most Follows/i.test(head)) {
          data.follows = sectionCards(secs[i]);
        } else if (/User Collections/i.test(head)) {
          data.collections = scrapeCollections(secs[i]);
        }
      }
      return data;
    }

    // Covers the content, not just the counts: the site refreshes its cached rails
    // after first paint and the order or members can change at the same length.
    function dataSig(d) {
      function ids(list) { return list.slice(0, 20).map(function (c) { return c.href + '#' + c.pct + c.ch; }).join(','); }
      return [d.history ? d.history.href + d.history.pct + d.history.ch + d.history.time : '', ids(d.historyAll), ids(d.newCh), ids(d.popular), ids(d.latest), ids(d.follows), d.collections.length].join('|');
    }

    function dataReady(d) {
      var rails = [d.newCh, d.popular, d.latest, d.follows];
      for (var i = 0; i < rails.length; i++) if (rails[i].length >= 3) return true;
      return !!d.history;
    }

    function coverEl(d, cls) {
      var cover = el('div', cls || 'cg2-cover');
      if (d.img) {
        var img = document.createElement('img');
        img.src = d.img; img.alt = ''; img.loading = 'lazy';
        cover.appendChild(img);
      } else {
        cover.appendChild(el('span', 'cg2-initial', (d.title || '?').charAt(0).toUpperCase()));
      }
      if (d.badge) cover.appendChild(el('span', 'cg2-chap', d.badge));
      else if (d.pct) cover.appendChild(el('span', 'cg2-prog', d.pct));
      return cover;
    }

    function railSection(title, seeHref, cards, max) {
      var wrap = el('div', '');
      var head = el('div', 'cg2-sechead');
      head.appendChild(el('h2', '', title));
      var see = el('a', 'cg2-seeall', 'See all \u203A');
      see.href = seeHref;
      head.appendChild(see);
      wrap.appendChild(head);
      var rail = el('div', 'cg2-rail');
      cards.slice(0, max || 10).forEach(function (c) {
        var a = el('a', 'cg2-card');
        a.href = c.href;
        a.appendChild(coverEl(c));
        a.appendChild(el('div', 'cg2-t', c.title));
        a.appendChild(el('div', 'cg2-m', c.time || c.ch || ''));
        rail.appendChild(a);
      });
      wrap.appendChild(rail);
      return wrap;
    }

    function render(d) {
      overlay.innerHTML = '';
      // header
      var head = el('div', 'cg2-head');
      var mark = el('img', 'cg2-mark');
      mark.src = LOGO_URI; mark.alt = '';
      head.appendChild(mark);
      var pill = el('div', 'cg2-searchpill cg2-glass');
      pill.appendChild(svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 15));
      pill.appendChild(el('span', '', 'Search titles, users...'));
      head.appendChild(pill);
      var notifBell = document.querySelector('.notifbell');
      if (notifBell) {
        var bell = el('div', 'cg2-iconbtn cg2-glass');
        bell.appendChild(svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 0-3.4 0"/>', 17));
        if (document.querySelector('.notifbell__dot')) bell.appendChild(el('span', 'cg2-dot'));
        bell.addEventListener('click', function () { location.href = '/user?tab=notifs'; });
        head.appendChild(bell);
      }
      var siteAvatar = document.querySelector('.topnav .uavatar');
      if (siteAvatar) {
        var av = el('div', 'cg2-avatar');
        var avImg = siteAvatar.querySelector('img');
        if (avImg && avImg.getAttribute('src')) {
          var ai = document.createElement('img');
          ai.src = avImg.getAttribute('src'); ai.alt = '';
          av.appendChild(ai);
        } else {
          av.textContent = (txt(siteAvatar).charAt(0) || '?').toUpperCase();
        }
        av.addEventListener('click', function () { location.href = '/user'; });
        head.appendChild(av);
      }
      if (!notifBell && !siteAvatar) {
        var siteLogin = document.querySelector('.login-btn, [class*="login"] button, a[href*="/login"], button');
        var loginBtn = el('div', 'cg2-login', 'Log in');
        loginBtn.addEventListener('click', function () {
          var lb = document.querySelector('.login-btn');
          if (lb) { lb.click(); return; }
          var btns = document.querySelectorAll('button, a');
          for (var li = 0; li < btns.length; li++) {
            if ((btns[li].textContent || '').trim().toLowerCase() === 'log in' ||
                (btns[li].textContent || '').trim().toLowerCase() === 'login') {
              btns[li].click(); return;
            }
          }
          location.href = '/login';
        });
        head.appendChild(loginBtn);
      }
      overlay.appendChild(head);
      // search sheet: live results are mirrored from the site's own search
      // dropdown (driven underneath the overlay), so no API token handling here.
      var sheet = el('div', 'cg2-searchsheet cg2-glass');
      var form = el('form', 'cg2-searchform');
      var input = el('input', 'cg2-searchinput');
      input.type = 'search'; input.placeholder = 'Search titles or users...'; input.setAttribute('autocomplete', 'off');
      var go = el('button', 'cg2-searchgo', 'Search');
      go.type = 'submit';
      form.appendChild(input); form.appendChild(go);
      sheet.appendChild(form);
      var sres = el('div', 'cg2-sres');
      sheet.appendChild(sres);
      overlay.appendChild(sheet);
      var siteInput = null;
      var siteSearchArmed = false;
      var siteSearchTimer = null;
      var siteSearchPoll = null;
      var lastMirroredQ = null;
      function findSiteSearchInput() {
        if (siteInput && siteInput.isConnected) return siteInput;
        var all = document.querySelectorAll('input');
        for (var i = 0; i < all.length; i++) {
          var cand = all[i];
          if (cand.type === 'text' && cand.placeholder === 'Search titles or users...' && !cand.classList.contains('cg2-searchinput')) { siteInput = cand; return cand; }
        }
        return null;
      }
      function setSiteInputValue(v) {
        var inp = findSiteSearchInput();
        if (!inp) return false;
        try {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(inp, v);
        } catch (e) { try { inp.value = v; } catch (e2) {} }
        try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        return true;
      }
      function armSiteSearch(open) {
        // The site search query only runs while its form is focused and needs
        // #app-root laid out, so reveal it while our sheet is open. Hide the
        // site UI visually (layout stays) so its popover cannot leak above
        // the overlay; results are mirrored into our sheet instead.
        try {
          if (open) {
            document.documentElement.classList.remove('__cg-home2-on');
            setSiteSearchUiHidden(true);
            var tog = document.querySelector('.search-toggle');
            var inp = findSiteSearchInput();
            if (inp && !(inp.offsetWidth || inp.offsetHeight)) {
              if (tog) {
                tog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
                tog.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
                tog.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
              }
            }
            siteSearchArmed = true;
          } else {
            siteSearchArmed = false;
            if (siteSearchPoll) { clearInterval(siteSearchPoll); siteSearchPoll = null; }
            setSiteSearchUiHidden(false);
            if (isHome2Route()) document.documentElement.classList.add('__cg-home2-on');
            var inp2 = findSiteSearchInput();
            if (inp2) setSiteInputValue('');
          }
        } catch (e) {}
      }
      function mirrorSiteResults(q) {
        sres.innerHTML = '';
        if (!q) { lastMirroredQ = null; return; }
        var pop = document.querySelector('.search-pop__panel');
        var itemEls = pop ? pop.querySelectorAll('.search-pop__item--result, .search-pop__item--user') : null;
        var statusEl = pop ? pop.querySelector('.search-pop__status') : null;
        var emptyEl = pop ? pop.querySelector('.search-pop__empty') : null;
        var shown = 0;
        if (itemEls) {
          for (var i = 0; i < itemEls.length && shown < 8; i++) {
            var it = itemEls[i];
            var link = it.querySelector('a[href]');
            if (!link) continue;
            var href = link.getAttribute('href');
            var titleEl = it.querySelector('.search-pop__item-title');
            var title = titleEl ? txt(titleEl) : txt(link);
            if (!title || !href) continue;
            var subEl = it.querySelector('.search-pop__item-sub');
            var sub = subEl ? txt(subEl).replace(/\s*·\s*/g, ' · ') : '';
            var metaEl = it.querySelector('.search-pop__item-meta');
            var meta = metaEl ? txt(metaEl) : '';
            var imgEl = it.querySelector('.search-pop__thumb img, .search-pop__avatar img, img');
            var row = el('a', 'cg2-sritem');
            row.href = href;
            if (imgEl && imgEl.getAttribute('src')) {
              var th = el('img', 'cg2-srthumb' + (it.classList.contains('search-pop__item--user') ? ' cg2-sravatar' : ''));
              th.src = imgEl.getAttribute('src'); th.alt = ''; th.loading = 'lazy';
              row.appendChild(th);
            }
            var body = el('div', 'cg2-srbody');
            body.appendChild(el('div', 'cg2-srtitle', title));
            if (sub) body.appendChild(el('div', 'cg2-srsub', sub));
            row.appendChild(body);
            if (meta) row.appendChild(el('div', 'cg2-srmeta', meta));
            (function (targetHref) {
              row.addEventListener('click', function (e) {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
                e.preventDefault();
                location.href = targetHref;
              });
            })(href);
            sres.appendChild(row);
            shown++;
          }
        }
        if (!shown) {
          var msg = statusEl ? txt(statusEl) : (emptyEl ? txt(emptyEl) : 'Searching...');
          if (msg) sres.appendChild(el('div', 'cg2-srstatus', msg));
        }
        if (shown) {
          var more = el('a', 'cg2-srmore', 'View all results for "' + q + '"');
          more.href = '/browse?q=' + encodeURIComponent(q) + '&sort=relevance%3Adesc';
          more.addEventListener('click', function (e) { e.preventDefault(); location.href = more.href; });
          sres.appendChild(more);
        }
        lastMirroredQ = q;
      }
      function sitePopFingerprint(q) {
        var pop = document.querySelector('.search-pop__panel');
        if (!pop) return q + '|nopop';
        var items = pop.querySelectorAll('.search-pop__item--result, .search-pop__item--user');
        var firstLink = items.length ? items[0].querySelector('a[href]') : null;
        var first = firstLink ? firstLink.getAttribute('href') : '';
        var st = pop.querySelector('.search-pop__status') ? 'loading' : (pop.querySelector('.search-pop__empty') ? 'empty' : 'done');
        return q + '|' + st + '|' + items.length + '|' + (first || '');
      }
      function scheduleMirror(q) {
        if (siteSearchTimer) clearTimeout(siteSearchTimer);
        siteSearchTimer = setTimeout(function () {
          if (!siteSearchArmed) return;
          setSiteInputValue(q);
          if (!q) { sres.innerHTML = ''; lastMirroredQ = null; return; }
          if (!siteSearchPoll) {
            var lastFp = '';
            siteSearchPoll = setInterval(function () {
              if (!siteSearchArmed) return;
              var cur = (input.value || '').trim();
              var fp = sitePopFingerprint(cur);
              if (fp !== lastFp) { lastFp = fp; mirrorSiteResults(cur); }
              if (fp.indexOf('|done|') >= 0 || fp.indexOf('|empty|') >= 0) { clearInterval(siteSearchPoll); siteSearchPoll = null; }
            }, 180);
          }
        }, 220);
      }
      input.addEventListener('input', function () {
        var q = (input.value || '').trim();
        if (!siteSearchArmed) return;
        scheduleMirror(q);
      });
      pill.addEventListener('click', function () {
        var willOpen = !sheet.classList.contains('open');
        sheet.classList.toggle('open');
        armSiteSearch(willOpen);
        if (willOpen) { try { input.focus(); } catch (e) {} if ((input.value || '').trim()) scheduleMirror((input.value || '').trim()); }
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = (input.value || '').trim();
        if (q) location.href = '/browse?q=' + encodeURIComponent(q) + '&sort=relevance%3Adesc';
      });
      // announcement from the site, structured as individual items
      var ann = document.querySelector('.announce');
      if (ann) {
        var rawLis = ann.querySelectorAll('li');
        var annRaw = [];
        if (rawLis.length) {
          for (var ai = 0; ai < rawLis.length; ai++) {
            var rawLi = rawLis[ai];
            var t = txt(rawLi);
            if (!t) continue;
            var linkEl = rawLi.querySelector('a[href]');
            annRaw.push({
              text: t,
              href: linkEl ? linkEl.getAttribute('href') : null,
              linkText: linkEl ? txt(linkEl) : null,
              html: rawLi.innerHTML
            });
          }
        } else {
          var fallbackTxt = txt(ann);
          if (fallbackTxt) {
            fallbackTxt.split(/\s*[•·]\s*/).forEach(function (part) {
              part = part.trim();
              if (part) annRaw.push({ text: part, href: null, linkText: null, html: null });
            });
          }
        }
        if (annRaw.length) {
          function classifyAnn(text) {
            var low = text.toLowerCase();
            // SVG paths matching dock style: 24x24, stroke 2.1 round
            if (/fixed|google sign|sign.?in/i.test(text)) return {
              cls: 'fix',
              iconPath: '<path d="M5 13l3 3L19 5"/>',
              acc: '#4ade80'
            };
            if (/bookmark|domain|comix\.name/i.test(text)) return {
              cls: 'info',
              iconPath: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
              acc: 'rgb(var(--cg-a4,34,211,238))'
            };
            if (/webtoon|taken down|notice|about/i.test(text)) return {
              cls: 'warn',
              iconPath: '<path d="M12 9v5"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/>',
              acc: '#fbbf24'
            };
            if (/mangabaka|anilist|auto.?sync|connect/i.test(text)) return {
              cls: 'sync',
              iconPath: '<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M3 8h5v5"/><path d="M21 16h-5v-5"/>',
              acc: '#a855f7'
            };
            return {
              cls: 'info',
              iconPath: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01"/><path d="M12 12v4"/>',
              acc: 'rgb(var(--cg-a4,34,211,238))'
            };
          }
          function linkifyText(item) {
            var frag = document.createDocumentFragment();
            var txtFull = item.text;
            var domainRe = /(comix\.name|mangabaka|anilist)/gi;
            var last = 0, m;
            while ((m = domainRe.exec(txtFull)) !== null) {
              if (m.index > last) frag.appendChild(document.createTextNode(txtFull.slice(last, m.index)));
              var l = document.createElement('span');
              l.className = 'cg2-link';
              l.textContent = m[0];
              (function (dom) {
                l.addEventListener('click', function (e) {
                  e.stopPropagation();
                  if (dom.toLowerCase().indexOf('comix.name') !== -1) {
                    try { window.open('https://' + dom, '_blank'); } catch (err) {}
                  } else if (dom.toLowerCase() === 'mangabaka') {
                    location.href = '/settings';
                  } else if (dom.toLowerCase() === 'anilist') {
                    location.href = '/settings';
                  }
                });
              })(m[0]);
              frag.appendChild(l);
              last = domainRe.lastIndex;
            }
            if (last < txtFull.length) frag.appendChild(document.createTextNode(txtFull.slice(last)));
            if (!frag.childNodes.length) frag.appendChild(document.createTextNode(txtFull));
            return frag;
          }

          var annWrap = el('div', 'cg2-annwrap');
          var annHead = el('div', 'cg2-annhead');
          var annTitle = el('div', 'cg2-anntitle');
          annTitle.appendChild(svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/>', 13));
          annTitle.appendChild(el('span', '', (annRaw.length > 1 ? annRaw.length + ' Updates' : 'Notice')));
          annHead.appendChild(annTitle);
          if (annRaw.length > 2) {
            var disBtn = el('span', 'cg2-anndism', 'Dismiss');
            disBtn.addEventListener('click', function () { annWrap.style.display = 'none'; });
            annHead.appendChild(disBtn);
          }
          annWrap.appendChild(annHead);

          var annList = el('div', 'cg2-annlist');
          var COLLAPSE_AT = 2;
          var expanded = annRaw.length <= COLLAPSE_AT + 1;

          function buildItem(item) {
            var meta = classifyAnn(item.text);
            var row = el('div', 'cg2-annitem cg2-glass');
            row.style.setProperty('--cg2-acc', meta.acc);
            var ic = el('div', 'cg2-annic ' + meta.cls);
            ic.appendChild(svg(meta.iconPath, 14));
            row.appendChild(ic);
            var body = el('div', 'cg2-annbody');
            var tWrap = el('div', 'cg2-anntext');
            if (item.href) {
              var frag2 = linkifyText(item);
              tWrap.appendChild(frag2);
            } else {
              tWrap.appendChild(linkifyText(item));
            }
            body.appendChild(tWrap);
            row.appendChild(body);
            if (annRaw.length <= 2) {
              var x = el('span', 'cg2-annx', '×');
              x.addEventListener('click', function (e) {
                e.stopPropagation();
                row.style.display = 'none';
                if (!annList.querySelector('.cg2-annitem:not([style*="display: none"])')) annWrap.style.display = 'none';
              });
              row.appendChild(x);
            }
            return row;
          }

          function renderItems(showAll) {
            annList.innerHTML = '';
            var toShow = showAll ? annRaw : annRaw.slice(0, COLLAPSE_AT);
            toShow.forEach(function (it) { annList.appendChild(buildItem(it)); });
            if (!showAll && annRaw.length > COLLAPSE_AT) {
              var more = el('div', 'cg2-annmore', '');
              more.appendChild(el('span', '', '+' + (annRaw.length - COLLAPSE_AT) + ' more'));
              more.appendChild(svg('<path d="M6 9l6 6 6-6"/>', 13));
              more.addEventListener('click', function () { renderItems(true); });
              annList.appendChild(more);
            }
          }
          renderItems(expanded);
          annWrap.appendChild(annList);
          overlay.appendChild(annWrap);
        }
      }
      // continue reading hero
      if (d.history) {
        var hc = d.history;
        var hero = el('a', 'cg2-hero');
        hero.href = hc.href;
        if (hc.img) {
          var hi = document.createElement('img');
          hi.className = 'cg2-heroimg'; hi.src = hc.img; hi.alt = ''; hi.loading = 'lazy';
          hero.appendChild(hi);
        }
        hero.appendChild(el('div', 'cg2-heroshade'));
        hero.appendChild(el('div', 'cg2-herobadge cg2-glass', 'CONTINUE READING'));
        var hb = el('div', 'cg2-herobottom cg2-glass');
        var hleft = el('div', '');
        hleft.style.cssText = 'flex:1;min-width:0';
        hleft.appendChild(el('div', 'cg2-herotitle', hc.title));
        var metaParts = [];
        if (hc.ch) metaParts.push(hc.ch);
        if (hc.pct) metaParts.push(hc.pct + ' read');
        if (hc.time) metaParts.push(hc.time);
        hleft.appendChild(el('div', 'cg2-herometa', metaParts.join(' \u00B7 ')));
        var track = el('div', 'cg2-track');
        var fill = el('div', 'cg2-fill');
        var pctNum = parseInt((hc.pct || '').replace('%', ''), 10);
        fill.style.width = isNaN(pctNum) ? '0%' : pctNum + '%';
        track.appendChild(fill);
        hleft.appendChild(track);
        hb.appendChild(hleft);
        var resume = el('span', 'cg2-resume');
        resume.appendChild(svg('<path d="M6 4l14 8-14 8z" fill="currentColor" stroke="none"/>', 11));
        resume.appendChild(document.createTextNode('Resume'));
        hb.appendChild(resume);
        hero.appendChild(hb);
        overlay.appendChild(hero);
      }
      // quick chips
      var chips = el('div', 'cg2-chips');
      var chipDefs = [
        ['Trending', '/browse?sort=views_7d%3Adesc&types=manhwa%2Cmanhua', true],
        ['Latest', '/browse', false],
        ['Collections', '/collections', false],
        ['Community', '/community', false]
      ];
      chipDefs.forEach(function (cd) {
        var chip = el('a', 'cg2-chip' + (cd[2] ? ' on' : ' cg2-glass'), cd[0]);
        chip.href = cd[1];
        chips.appendChild(chip);
      });
      overlay.appendChild(chips);
      // rails
      if (d.newCh.length >= 1) overlay.appendChild(railSection('New chapters from follows', '/user?tab=titles', d.newCh, 20));
      if (d.historyAll.length >= 1) overlay.appendChild(railSection('Reading history', '/user?tab=history', d.historyAll, 20));
      if (d.popular.length >= 2) {
        var pwrap = el('div', '');
        var phead = el('div', 'cg2-sechead');
        phead.appendChild(el('h2', '', 'Top today'));
        var psee = el('a', 'cg2-seeall', 'See all \u203A');
        psee.href = '/browse?sort=views_7d%3Adesc';
        phead.appendChild(psee);
        pwrap.appendChild(phead);
        d.popular.slice(0, 5).forEach(function (c, i) {
          var row = el('a', 'cg2-rankrow cg2-glass');
          row.href = c.href;
          row.appendChild(el('div', 'cg2-ranknum', c.rank || String(i + 1)));
          var th = document.createElement('img');
          th.className = 'cg2-thumb';
          if (c.img) th.src = c.img;
          th.alt = ''; th.loading = 'lazy';
          row.appendChild(th);
          var mid = el('div', '');
          mid.style.minWidth = '0';
          mid.appendChild(el('div', 'cg2-t', c.title));
          var mparts = [];
          if (c.ch) mparts.push(c.ch);
          if (c.time) mparts.push(c.time);
          mid.appendChild(el('div', 'cg2-m', mparts.join(' \u00B7 ')));
          row.appendChild(mid);
          row.appendChild(el('span', 'cg2-chev', '\u203A'));
          pwrap.appendChild(row);
        });
        overlay.appendChild(pwrap);
      }
      if (d.latest.length >= 2) overlay.appendChild(railSection('Latest updates', '/browse', d.latest));
      if (d.follows.length >= 2) overlay.appendChild(railSection('New comics', '/browse', d.follows));
      if (d.collections.length >= 1) {
        var cwrap = el('div', '');
        var chead = el('div', 'cg2-sechead');
        chead.appendChild(el('h2', '', 'User collections'));
        var csee = el('a', 'cg2-seeall', 'See all \u203A');
        csee.href = '/collections';
        chead.appendChild(csee);
        cwrap.appendChild(chead);
        var crow = el('div', 'cg2-collrow');
        d.collections.forEach(function (col) {
          var ca = el('a', 'cg2-coll cg2-glass');
          ca.href = col.href;
          var thumbs = el('div', 'cg2-thumbs');
          col.thumbs.forEach(function (src) {
            var ti = document.createElement('img');
            ti.src = src; ti.alt = ''; ti.loading = 'lazy';
            thumbs.appendChild(ti);
          });
          ca.appendChild(thumbs);
          ca.appendChild(el('div', 'cg2-t', col.name));
          ca.appendChild(el('div', 'cg2-m', col.meta || 'View collection'));
          crow.appendChild(ca);
        });
        cwrap.appendChild(crow);
        overlay.appendChild(cwrap);
      }
      // dock
      var dock = buildDock('/home');
      overlay.appendChild(dock);
      overlay.scrollTop = 0;
    }

    // Keep the overlay up until React unmounts the stock home, so it never flashes
    // between the URL change and the new route painting.
    var leaveTimer = null;
    function startLeaving(probe) {
      state = 'leaving';
      var t0 = Date.now();
      clearInterval(leaveTimer);
      leaveTimer = setInterval(function () {
        if (state !== 'leaving') { clearInterval(leaveTimer); return; }
        if (!probe.isConnected || Date.now() - t0 > 4000) {
          clearInterval(leaveTimer);
          hideOverlay();
          state = 'away';
        }
      }, 40);
    }

    function tick() {
      try {
        if (!isHome2Route()) {
          if (state === 'leaving') return;
          if (state !== 'away') {
            var probe = overlay ? document.querySelector('#app-root section') : null;
            if (probe) startLeaving(probe); else { hideOverlay(); state = 'away'; }
          }
          return;
        }
        if (state === 'leaving') {
          // came back to home before the new route replaced it
          clearInterval(leaveTimer);
          state = 'shown'; shownTries = 0; lastSig = '';
          return;
        }
        if (state === 'away') { state = 'seeking'; tries = 0; shownTries = 0; }
        if (state === 'shown') {
          shownTries++;
          // fast for the first ~21s (lazy sections), then every ~2s (site refetches on focus)
          if (shownTries > 60 && shownTries % 6) return;
          // never wipe a half-typed search
          if (overlay && overlay.querySelector('.cg2-searchsheet.open')) return;
          var d2 = scrape();
          var sig2 = dataSig(d2);
          if (sig2 !== lastSig) {
            var keepScroll = overlay ? overlay.scrollTop : 0;
            render(d2);
            if (overlay) overlay.scrollTop = keepScroll;
            lastSig = sig2;
          }
          return;
        }
        if (state === 'fallback') {
          if (tries < 12) { tries++; return; }
          tries = 0;
          if (!dataReady(scrape())) return;
          state = 'seeking';
        }
        if (state === 'seeking') {
          if (!ensureShell()) return;
          tries++;
          var d = scrape();
          if (dataReady(d)) {
            render(d);
            state = 'shown';
            shownTries = 0;
            lastSig = dataSig(d);
            return;
          }
          if (tries >= 48) { hideOverlay(); tries = 0; state = 'fallback'; }
        }
      } catch (e) {
        hideOverlay();
        tries = 0;
        state = 'fallback';
      }
    }

    // Route changes drive the machine synchronously: the stock home must be hidden
    // (and the leaving probe captured) before React renders the new route.
    function onNav() {
      try {
        if (isHome2Route() && state !== 'fallback') earlyHide();
        tick();
      } catch (e) {}
    }
    ['pushState', 'replaceState'].forEach(function (k) {
      var orig = history[k];
      history[k] = function () {
        var r = orig.apply(this, arguments);
        onNav();
        return r;
      };
    });
    window.addEventListener('popstate', onNav);

    if (isHome2Route() && !earlyHide()) {
      // documentElement does not exist yet at document start
      var rootWatch = new MutationObserver(function () {
        if (earlyHide()) rootWatch.disconnect();
      });
      rootWatch.observe(document, { childList: true });
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        poll = setInterval(tick, 350);
        tick();
      });
    } else {
      poll = setInterval(tick, 350);
      tick();
    }
  }

  try { if (cgEnabled('glass', true)) initGlassUI(); } catch (e) {}
  try { if (cgEnabled('home', true)) initHomeRedesign(); } catch (e) {}
})();
