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

  // 3D glass X from design/icon-final-512.png (Sculta render), 144px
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
      'body .topnav a.logo{display:inline-flex !important;align-items:center !important;flex:none !important;}',
      'body .topnav a.logo>svg{display:none !important;}',
      'body .topnav a.logo .__cg-top-logo{width:32px !important;height:32px !important;flex:none !important;object-fit:contain !important;filter:hue-rotate(var(--cg-hue,0deg)) drop-shadow(0 2px 6px rgba(var(--cg-a4,34,211,238),.35)) !important;}',
      'body .topnav a.logo .__cg-top-word{font-weight:800 !important;font-size:15px !important;line-height:1 !important;letter-spacing:.01em !important;color:#eef4ff !important;margin-left:8px !important;white-space:nowrap !important;text-shadow:0 1px 8px rgba(0,0,0,.35) !important;}',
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
      '#__cg_home2 .cg2-mark{width:46px;height:46px;flex:none;object-fit:contain;filter:hue-rotate(var(--cg-hue,0deg)) drop-shadow(0 4px 10px rgba(var(--cg-a4,34,211,238),.35));}',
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
