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
    if (el.id === '__comix_shield_css' || el.id === '__comix_glass_css' || el.id === '__cg_home2') return false;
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

  // Kill popunders: only same-site windows and known share links survive.
  var origOpen = window.open;
  window.open = function (url, target, features) {
    try {
      if (url == null || url === '') return null;
      var h = hostOf(url);
      if (!h) return null;
      if (h === 'comix.ws' || h.endsWith('.comix.ws')) {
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
  function initGlassUI() {
    var GLASS_CSS = [
      'body.__cg-ui .topnav,body.__cg-title .topnav,body.__cg-community .topnav,body.__cg-profile .topnav,body.__cg-collections .topnav{position:sticky !important;top:8px !important;left:12px !important;right:12px !important;width:auto !important;z-index:900 !important;margin:10px 12px 0 !important;border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.08) 45%, rgba(255,255,255,.04) 70%, rgba(255,255,255,.10)) !important;-webkit-backdrop-filter:blur(18px) saturate(180%) brightness(1.06) !important;backdrop-filter:blur(18px) saturate(180%) brightness(1.06) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), inset 0 -1px 1px rgba(255,255,255,.08), 0 10px 34px rgba(0,0,0,.38) !important;}',
      'body.__cg-ui .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-ui .topnav::before,body.__cg-ui .topnav::after,body.__cg-ui .topnav__inner::before,body.__cg-ui .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-ui .announce{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.15), rgba(255,255,255,.05) 45%, rgba(34,211,238,.06)), rgba(31,36,44,.78) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 3px 0 0 #22d3ee, inset 0 1px 0 rgba(255,255,255,.35), 0 14px 34px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .section__controls .nav-btn{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.18), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-ui .card__action{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.08)), rgba(8,10,14,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.6), 0 5px 16px rgba(0,0,0,.4) !important;color:#fff !important;}',
      'body.__cg-ui .card__action--menu{background:linear-gradient(135deg, rgba(103,232,249,.38), rgba(34,211,238,.18)), rgba(8,10,14,.28) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border-color:rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 5px 16px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .__cg-chip{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,.08)), rgba(8,10,14,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 5px 16px rgba(0,0,0,.4) !important;}',
      'body.__cg-ui .__cg-ringwrap{border-radius:999px !important;background:rgba(8,10,14,.30) !important;-webkit-backdrop-filter:blur(7px) !important;backdrop-filter:blur(7px) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 12px rgba(0,0,0,.35) !important;}',
      'body.__cg-ui .__cg-ringtext{border-radius:999px !important;background:rgba(8,10,14,.38) !important;-webkit-backdrop-filter:blur(7px) !important;backdrop-filter:blur(7px) !important;border:1px solid rgba(255,255,255,.4) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 12px rgba(0,0,0,.35) !important;}',
      'body.__cg-reader .rpage-floatctl__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.08)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(14px) saturate(170%) !important;backdrop-filter:blur(14px) saturate(170%) !important;border:1px solid rgba(255,255,255,.42) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.4) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-floatctl__chap{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.08)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(14px) saturate(170%) !important;backdrop-filter:blur(14px) saturate(170%) !important;border:1px solid rgba(255,255,255,.42) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.4) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-bottombar{background:linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,.05)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border-top:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 -8px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-reader .rpage-bottombar .rpage-iconbtn,body.__cg-reader .rpage-zoom__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-progress__seg.is-active{background:#22d3ee !important;box-shadow:0 0 10px rgba(34,211,238,.95) !important;}',
      'body.__cg-reader .rpage-chap-ending__nav-btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.35) !important;color:#fff !important;}',
      'body.__cg-reader .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-title .topnav::before,body.__cg-title .topnav::after,body.__cg-title .topnav__inner::before,body.__cg-title .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-title .mpage__poster .poster{border-radius:18px !important;overflow:hidden !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 14px 34px rgba(0,0,0,.45) !important;}',
      'body.__cg-title .mpage__badge:not(.mpage__badge--rank){border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__reviews-chip{border-radius:14px !important;background:linear-gradient(150deg, rgba(255,255,255,.15), rgba(255,255,255,.05) 45%, rgba(74,222,128,.07)), rgba(31,36,44,.72) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 10px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .mpage__covers-link{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.32) !important;}',
      'body.__cg-title .mpage__read{border-radius:16px !important;background:linear-gradient(135deg, rgba(103,232,249,.85), rgba(34,211,238,.62)) !important;-webkit-backdrop-filter:blur(10px) saturate(170%) !important;backdrop-filter:blur(10px) saturate(170%) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.75), inset 0 -1px 1px rgba(8,145,178,.35), 0 10px 30px rgba(34,211,238,.28) !important;}',
      'body.__cg-title .mpage__follow-btn,body.__cg-title .mpage__collect-btn{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,32,44,.55) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(103,232,249,.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 8px 24px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .mpage__cta-icon{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.32) !important;}',
      'body.__cg-title .mpage__details-shell-toggle{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.15), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__tags-more{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-title .mchap-search{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__group .ubtn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mchap-toolbar__sort{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mchap-toolbar__sort .useg__btn.is-on{border-radius:10px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body.__cg-title .mchap-item{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-title .__cg-row-current{background:linear-gradient(135deg, rgba(103,232,249,.20), rgba(34,211,238,.08)), rgba(13,42,52,.92) !important;border-color:rgba(103,232,249,.45) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 8px 24px rgba(8,145,178,.25) !important;}',
      'body.__cg-browse .filter-search{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .filter-search input{background:transparent !important;}',
      'body.__cg-browse .filter-adv-toggle{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .filter-grid .fdrop__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .filter-actions .btn,body.__cg-browse .filter-adjust__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .view-toggle{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-browse .view-toggle__btn.is-active{border-radius:9px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body.__cg-browse .lrow{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-browse .lrow .poster{border-radius:12px !important;overflow:hidden !important;}',
      'body.__cg-browse .list-grid--cards .card{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-browse .list-grid--cards .poster{border-radius:16px 16px 0 0 !important;overflow:hidden !important;}',
      'body.__cg-ui .search__form,body.__cg-title .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-ui .search__close,body.__cg-title .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-ui .search__browse,body.__cg-title .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.16)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-community .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-community .topnav::before,body.__cg-community .topnav::after,body.__cg-community .topnav__inner::before,body.__cg-community .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-community .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-community .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-community .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.16)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-community .ubtn--primary{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.75), inset 0 -1px 1px rgba(8,47,48,.20), 0 8px 24px rgba(0,0,0,.35) !important;}',
      'body.__cg-community .community__category-trigger{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__nav .utab{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4) !important;}',
      'body.__cg-community .community__nav .utab.is-on{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border-color:rgba(165,243,252,.5) !important;}',
      'body.__cg-community .community__search{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__search input{background:transparent !important;}',
      'body.__cg-community .filter-adjust__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-community .community__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body.__cg-community .cpost-card{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-community .cpost-flag{border:1px solid rgba(103,232,249,.35) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35) !important;}',
      'body.__cg-community .cpost-menu__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.4) !important;}',
      'body.__cg-global .settings-dialog__panel{border-radius:24px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(20px) saturate(175%) !important;backdrop-filter:blur(20px) saturate(175%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 40px 80px -20px rgba(0,0,0,.6) !important;}',
      'body.__cg-global .settings-dialog__close{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-global .settings-switch-row{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(22,26,33,.85) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 6px 18px rgba(0,0,0,.25) !important;}',
      'body.__cg-global .settings-advanced-row{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(22,26,33,.85) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 6px 18px rgba(0,0,0,.25) !important;}',
      'body.__cg-global .ui-switch{background-image:linear-gradient(135deg, rgba(255,255,255,.35), rgba(255,255,255,.05)) !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35), inset 0 1px 1px rgba(255,255,255,.45) !important;}',
      'body.__cg-global .ui-switch__thumb{box-shadow:0 1px 5px rgba(0,0,0,.4), inset 0 1px 1px rgba(255,255,255,.6) !important;}',
      'body.__cg-global .settings-dialog__foot{background:linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(10,12,16,.35) !important;border-top:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.20) !important;}',
      'body.__cg-global .settings-dialog__reset{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35) !important;}',
      'body.__cg-global .settings-dialog__save{border-radius:12px !important;background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.55), inset 0 1px 1px rgba(255,255,255,.7), 0 8px 24px rgba(34,211,238,.25) !important;}',
      'body.__cg-global .__cg-profile-menu{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;overflow:hidden !important;}',
      'body.__cg-global .__cg-profile-head{background:rgba(255,255,255,.07) !important;border-bottom:1px solid rgba(255,255,255,.12) !important;}',
      'body.__cg-global .__cg-signout-row{background:rgba(255,255,255,.06) !important;border-top:1px solid rgba(255,255,255,.12) !important;}',
      'body.__cg-profile .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-profile .topnav::before,body.__cg-profile .topnav::after,body.__cg-profile .topnav__inner::before,body.__cg-profile .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-profile .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-profile .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-profile .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.16)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-profile .pp__hero{border-radius:20px !important;overflow:hidden !important;background:linear-gradient(150deg, rgba(255,255,255,.13), rgba(255,255,255,.04) 45%, rgba(34,211,238,.05)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 14px 36px rgba(0,0,0,.35) !important;}',
      'body.__cg-profile .pp__avatar .uavatar{box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 8px 22px rgba(0,0,0,.4) !important;}',
      'body.__cg-profile .pp .utab.is-on{color:#fff !important;text-shadow:0 0 14px rgba(34,211,238,.55) !important;}',
      'body.__cg-profile .__cg-section-switch{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-profile .__cg-form-card{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .__cg-form-card input:not([type="file"]):not([type="checkbox"]):not([type="radio"]),body.__cg-profile .__cg-form-card textarea,body.__cg-profile .__cg-form-card select{background:rgba(255,255,255,.07) !important;border:1px solid rgba(255,255,255,.20) !important;border-radius:12px !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12) !important;}',
      'body.__cg-profile .__cg-form-card .ubtn--primary{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.55), inset 0 1px 1px rgba(255,255,255,.7), 0 8px 24px rgba(34,211,238,.25) !important;}',
      'body.__cg-profile .__cg-note-bar{border-radius:14px !important;background:linear-gradient(150deg, rgba(255,255,255,.15), rgba(255,255,255,.05) 45%, rgba(34,211,238,.06)), rgba(31,36,44,.78) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:inset 3px 0 0 #22d3ee, inset 0 1px 0 rgba(255,255,255,.35), 0 10px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-profile .cm-widget__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-profile .cm-widget__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body.__cg-profile .__cg-composer{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-profile .__cg-composer textarea{background:transparent !important;}',
      'body.__cg-profile .__cg-empty{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .cm-item{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .__cg-hist-row{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-profile .__cg-hist-row .poster{border-radius:12px !important;overflow:hidden !important;}',
      'body.__cg-profile .__cg-ringwrap{border-radius:999px !important;background:rgba(8,10,14,.30) !important;-webkit-backdrop-filter:blur(7px) !important;backdrop-filter:blur(7px) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 12px rgba(0,0,0,.35) !important;}',
      /* header hamburger menu, present on every route so not route-scoped */
      'body .browse-pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .browse-pop__head{color:rgba(234,246,255,.55) !important;}',
      'body .browse-pop__row:hover,body .browse-pop__row:active{background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;color:#fff !important;}',
      'body .browse-pop__row:hover .browse-pop__row-icon,body .browse-pop__row:active .browse-pop__row-icon{color:#67e8f9 !important;}',
      'body .browse-pop__all{border-radius:12px !important;background:linear-gradient(135deg, rgba(103,232,249,.28), rgba(34,211,238,.14)), rgba(10,12,16,.35) !important;border:1px solid rgba(165,243,252,.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(34,211,238,.18) !important;color:#eaf6ff !important;}',
      'body .browse-pop__all:hover{color:#fff !important;}',
      'body .browse .icon-btn--active{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;box-shadow:inset 0 0 0 1px rgba(165,243,252,.45), inset 0 1px 1px rgba(255,255,255,.4) !important;color:#fff !important;}',
      /* cover surrounds on home cards: poster frame, corner chips, progress ring, action popover */
      'body.__cg-ui .card__poster-wrap .poster,body.__cg-browse .card__poster-wrap .poster{border:1px solid rgba(255,255,255,.42) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.38), inset 0 0 0 1px rgba(255,255,255,.08), 0 0 18px rgba(34,211,238,.12), 0 12px 28px rgba(0,0,0,.40) !important;}',
      'body .card__reading-badge,body .poster__chapter{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,.08)), rgba(8,10,14,.38) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 5px 16px rgba(0,0,0,.35) !important;color:#fff !important;}',
      'body .card__rank{background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)), rgba(8,10,14,.38) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 12px rgba(0,0,0,.35) !important;}',
      'body .card__progress{border-radius:999px !important;-webkit-backdrop-filter:blur(6px) !important;backdrop-filter:blur(6px) !important;}',
      'body .card__progress>svg>circle:first-child{fill:rgba(8,10,14,.32) !important;}',
      'body .card__action.is-on{background:linear-gradient(135deg, rgba(103,232,249,.42), rgba(34,211,238,.20)), rgba(8,10,14,.28) !important;border-color:rgba(255,255,255,.55) !important;}',
      'body .card__menu-pop{border-radius:16px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .card__menu-pop .fdrop__item:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body .card__menu-pop .fdrop__item.is-active{background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.14)) !important;color:#a5f3fc !important;}',
      /* notifications dropdown and full notifications list */
      'body .notifpop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;overflow:hidden !important;}',
      'body .notifbell .icon-btn--active{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;box-shadow:inset 0 0 0 1px rgba(165,243,252,.45), inset 0 1px 1px rgba(255,255,255,.4) !important;color:#fff !important;}',
      'body .notifpop__mark{border-radius:10px !important;}',
      'body .notifpop__mark:hover{background:rgba(255,255,255,.10) !important;}',
      'body .notifpop__tabs{background:rgba(255,255,255,.05) !important;border:1px solid rgba(255,255,255,.10) !important;border-radius:14px !important;padding:4px !important;}',
      'body .notifpop__tab{border-radius:10px !important;}',
      'body .notifpop__tab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .notifpop__tab.is-on{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;color:#fff !important;}',
      'body .notifpop__item{border-radius:12px !important;}',
      'body .notifpop__item:hover{background:rgba(255,255,255,.08) !important;}',
      'body .notifpop__icon{background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;border:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.35) !important;}',
      'body .notifpop__item.is-unread .notifpop__icon{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border-color:rgba(165,243,252,.45) !important;color:#a5f3fc !important;}',
      'body .notifpop__poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.35) !important;}',
      'body .notifpop__all{border-radius:12px !important;background:linear-gradient(135deg, rgba(103,232,249,.28), rgba(34,211,238,.14)), rgba(10,12,16,.35) !important;border:1px solid rgba(165,243,252,.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(34,211,238,.18) !important;color:#eaf6ff !important;}',
      'body .notifpop__all:hover{color:#fff !important;}',
      'body.__cg-profile .nrow{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-profile .nrow__icon{background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.05)) !important;border:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.35) !important;}',
      'body.__cg-profile .nrow.is-unread .nrow__icon{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border-color:rgba(165,243,252,.45) !important;color:#a5f3fc !important;}',
      'body.__cg-profile .nrow__poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;}',
      /* title page group filter dropdown panel */
      'body.__cg-title .mpage__group .fdrop__pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body.__cg-title .mpage__group .fdrop__item{border-radius:10px !important;}',
      'body.__cg-title .mpage__group .fdrop__item:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body.__cg-title .mpage__group .fdrop__item.is-active{background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.14)) !important;color:#a5f3fc !important;}',
      /* header search popover: recent searches and live results share this panel */
      'body .search-pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.92) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .search-pop__item{border-radius:12px !important;}',
      'body .search-pop__item:hover,body .search-pop__item.is-focused{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .search-pop__clear{border-radius:8px !important;}',
      'body .search-pop__clear:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body .search-pop__remove:hover{background:rgba(255,255,255,.12) !important;border-radius:999px !important;color:#fff !important;}',
      'body .search-pop__thumb{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.35) !important;}',
      'body .search-pop__thumb .poster{border-radius:10px !important;}',
      'body .search-pop__tabs{background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.88) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;}',
      'body .search-pop__tab{border-radius:10px !important;}',
      'body .search-pop__tab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .search-pop__tab.is-on{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;color:#fff !important;}',
      'body .search-pop__more{border-radius:12px !important;background:linear-gradient(135deg, rgba(103,232,249,.28), rgba(34,211,238,.14)), rgba(10,12,16,.35) !important;border:1px solid rgba(165,243,252,.35) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(34,211,238,.18) !important;color:#eaf6ff !important;}',
      'body .search-pop__more:hover{color:#fff !important;}',
      /* audit batch: remaining solid surfaces found by the runtime glass audit */
      'body .icon-btn--active{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;box-shadow:inset 0 0 0 1px rgba(165,243,252,.45), inset 0 1px 1px rgba(255,255,255,.4) !important;color:#fff !important;}',
      'body .login-btn{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 20px rgba(34,211,238,.35) !important;}',
      'body .nav-btn{background:linear-gradient(135deg, rgba(255,255,255,.18), rgba(255,255,255,.07)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body .nav-btn:hover:not(:disabled){background:linear-gradient(135deg, rgba(255,255,255,.26), rgba(255,255,255,.10)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .view-more{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .view-more:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .footer{background:linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.02)), rgba(13,17,23,.78) !important;-webkit-backdrop-filter:blur(14px) saturate(160%) !important;backdrop-filter:blur(14px) saturate(160%) !important;border-top:1px solid rgba(255,255,255,.14) !important;}',
      'body .btn--soft,body .ubtn--soft{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .btn--soft:hover,body .ubtn--soft:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .modal__card{border-radius:24px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.90) !important;-webkit-backdrop-filter:blur(20px) saturate(175%) !important;backdrop-filter:blur(20px) saturate(175%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 40px 80px -20px rgba(0,0,0,.6) !important;}',
      'body .auth__social{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .auth__social:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;}',
      'body .modal__card .input,body .auth__field input,body .input--area{background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.18) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.12) !important;}',
      'body .modal__card .input:focus,body .auth__field input:focus,body .input--area:focus{box-shadow:0 0 0 3px rgba(34,211,238,.28) !important;}',
      'body.__cg-ui .filter-group{background:rgba(255,255,255,.05) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.12) !important;border-radius:12px !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.12) !important;}',
      'body.__cg-ui .filter-btn{border-radius:9px !important;}',
      'body.__cg-ui .filter-btn.is-active{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;color:#fff !important;}',
      'body .pager__btn{background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .pager__btn:hover:not(:disabled){background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body .npager__num:hover,body .npager__nav:hover:not(:disabled){background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body .npager__num.is-active{background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;color:#fff !important;}',
      'body .fdrop__num{background:linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.18) !important;}',
      'body .fdrop__num:focus{box-shadow:0 0 0 3px rgba(34,211,238,.28) !important;}',
      'body.__cg-title .mpage__chip{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .mpage__chip:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;color:#fff !important;}',
      'body.__cg-title .cm-widget__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-title .cm-widget__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body .cm-empty{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-community .community__category-menu{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.90) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body.__cg-community .community__category-menu .utab{border-radius:12px !important;}',
      'body.__cg-community .community__category-menu .utab:hover{background:rgba(255,255,255,.08) !important;color:#fff !important;}',
      'body.__cg-community .community__category-menu .utab.is-on{background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.14)) !important;color:#a5f3fc !important;}',
      'body .footer__baseline{background:rgba(255,255,255,.04) !important;border-top:1px solid rgba(255,255,255,.10) !important;}',
      'body .modal__primary{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;border-radius:12px !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 20px rgba(34,211,238,.35) !important;}',
      /* user collections list and detail, header included via __cg-collections */
      'body.__cg-collections .topnav__inner{background:transparent !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-collections .topnav::before,body.__cg-collections .topnav::after,body.__cg-collections .topnav__inner::before,body.__cg-collections .topnav__inner::after{content:none !important;display:none !important;background:none !important;border:none !important;box-shadow:none !important;}',
      'body.__cg-collections .search__form{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)), rgba(10,12,16,.45) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 10px 30px rgba(0,0,0,.4) !important;}',
      'body.__cg-collections .search__close{border-radius:10px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#eaf6ff !important;}',
      'body.__cg-collections .search__browse{border-radius:10px !important;background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.16)) !important;border:1px solid rgba(165,243,252,.45) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5) !important;}',
      'body.__cg-collections .usearch{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .fdrop__btn{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body .fdrop__btn:hover{background:linear-gradient(135deg, rgba(255,255,255,.24), rgba(255,255,255,.09)), rgba(10,12,16,.42) !important;}',
      'body .fdrop.is-open .fdrop__btn{box-shadow:0 0 0 3px rgba(34,211,238,.28) !important;}',
      'body .fdrop__pop{border-radius:18px !important;background:linear-gradient(150deg, rgba(255,255,255,.16), rgba(255,255,255,.05) 45%, rgba(34,211,238,.05)), rgba(16,20,27,.90) !important;-webkit-backdrop-filter:blur(18px) saturate(170%) !important;backdrop-filter:blur(18px) saturate(170%) !important;border:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 24px 60px rgba(0,0,0,.55) !important;}',
      'body .fdrop__pop .fdrop__item{border-radius:10px !important;}',
      'body .fdrop__pop .fdrop__item:hover{background:rgba(255,255,255,.10) !important;color:#fff !important;}',
      'body .fdrop__pop .fdrop__item.is-active{background:linear-gradient(135deg, rgba(103,232,249,.30), rgba(34,211,238,.14)) !important;color:#a5f3fc !important;}',
      'body.__cg-collections .ucp-card{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-collections .ucp-card:hover{background:linear-gradient(135deg, rgba(255,255,255,.13), rgba(255,255,255,.05)), rgba(22,26,33,.92) !important;}',
      'body.__cg-collections .ucoll,body.__cg-profile .ucoll{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-collections .ucoll:hover,body.__cg-profile .ucoll:hover{background:linear-gradient(135deg, rgba(255,255,255,.13), rgba(255,255,255,.05)), rgba(22,26,33,.92) !important;}',
      'body.__cg-collections .ucoll-empty,body.__cg-profile .ucoll-empty{border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.25) !important;}',
      'body.__cg-collections .ucp-card__item a,body.__cg-collections .ucoll__item a{border-radius:10px !important;}',
      'body.__cg-collections .ucp-card__item .poster,body.__cg-collections .ucoll__item .poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.35) !important;}',
      'body.__cg-collections .cdp-vote{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .view-toggle{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .view-toggle__btn.is-active{border-radius:9px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body.__cg-collections .lrow{border-radius:16px !important;background:linear-gradient(135deg, rgba(255,255,255,.09), rgba(255,255,255,.03)), rgba(22,26,33,.92) !important;border:1px solid rgba(255,255,255,.16) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 8px 22px rgba(0,0,0,.30) !important;}',
      'body.__cg-collections .lrow .poster{border-radius:12px !important;overflow:hidden !important;}',
      'body.__cg-collections .mpage__chip{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.26) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.4), 0 4px 14px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .cm-widget__sort{border-radius:12px !important;background:linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.06)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.24) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 18px rgba(0,0,0,.3) !important;}',
      'body.__cg-collections .cm-widget__sort .useg__btn.is-on{border-radius:9px !important;background:linear-gradient(135deg, rgba(103,232,249,.35), rgba(34,211,238,.18)) !important;border:1px solid rgba(165,243,252,.5) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 4px 14px rgba(34,211,238,.25) !important;}',
      'body .ubtn--primary{background-image:linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,.10) 55%, rgba(255,255,255,.18)) !important;border:1px solid rgba(255,255,255,.55) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.45), 0 6px 20px rgba(34,211,238,.30) !important;}'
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

    // Cheap and idempotent: runs synchronously on navigation so the glass CSS is
    // active in the same frame the new route renders (no stock-style flash).
    function syncRouteClasses() {
      if (!document.body) return;
      var home = isHomeRoute();
      var reader = isReaderRoute();
      var title = isTitleRoute();
      var browse = isBrowseRoute();
      var community = isCommunityRoute();
      var profile = isProfileRoute();
      var collections = isCollectionsRoute();
      var global = home || title || browse || community || profile || collections;
      document.body.classList.toggle('__cg-ui', home);
      document.body.classList.toggle('__cg-reader', reader);
      document.body.classList.toggle('__cg-title', title);
      document.body.classList.toggle('__cg-browse', browse);
      document.body.classList.toggle('__cg-community', community);
      document.body.classList.toggle('__cg-collections', collections);
      document.body.classList.toggle('__cg-global', global);
      document.body.classList.toggle('__cg-profile', profile);
      injectGlassCss();
      return global;
    }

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
      if (global) tagProfileMenu();
      if (profile) tagProfileExtras();
      if (home) tagChipsAndRings();
      if (title) tagCurrentChapterRows();
    }

    var uiPending = false, lastSync = 0;
    function runSync() {
      uiPending = false;
      lastSync = Date.now();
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
      '#__cg_home2{position:fixed;inset:0;z-index:2147483000;overflow-y:auto;-webkit-overflow-scrolling:touch;background:radial-gradient(420px 260px at -60px -40px,rgba(168,85,247,.28),transparent 65%),radial-gradient(420px 280px at 105% 0%,rgba(34,211,238,.20),transparent 65%),radial-gradient(500px 340px at 50% 108%,rgba(34,211,238,.10),transparent 65%),#0a0d12;color:#eef4ff;font-family:-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;padding:18px 16px 20px;}',
      'html.__cg-home2-on,html.__cg-home2-on body{background:#0a0d12 !important;}',
      'html.__cg-home2-on #app-root{display:none !important;}',
      'body.__cg-home2-lock{overflow:hidden !important;}',
      '#__cg_home2 .cg2-glass{background:linear-gradient(135deg,rgba(255,255,255,.16),rgba(255,255,255,.06)),rgba(13,17,23,.55);-webkit-backdrop-filter:blur(14px) saturate(170%);backdrop-filter:blur(14px) saturate(170%);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 1px rgba(255,255,255,.35),0 8px 24px rgba(0,0,0,.35);}',
      '#__cg_home2 .cg2-head{display:flex;align-items:center;gap:10px;margin-bottom:14px;}',
      '#__cg_home2 .cg2-mark{width:38px;height:38px;flex:none;border-radius:12px;display:grid;place-items:center;background:linear-gradient(145deg,#1b2432,#0d1117);border:1px solid rgba(34,211,238,.5);box-shadow:inset 0 1px 1px rgba(255,255,255,.35),0 0 18px rgba(34,211,238,.25);color:#22d3ee;font-weight:900;font-size:19px;font-style:italic;}',
      '#__cg_home2 .cg2-searchpill{flex:1;height:38px;border-radius:999px;display:flex;align-items:center;gap:8px;padding:0 14px;color:#93a3b8;font-size:13px;cursor:pointer;}',
      '#__cg_home2 .cg2-iconbtn{width:38px;height:38px;flex:none;border-radius:999px;display:grid;place-items:center;color:#dbeafe;position:relative;cursor:pointer;}',
      '#__cg_home2 .cg2-dot{position:absolute;top:8px;right:9px;width:8px;height:8px;border-radius:999px;background:#22d3ee;box-shadow:0 0 8px rgba(34,211,238,.9);border:1.5px solid #0a0d12;}',
      '#__cg_home2 .cg2-avatar{width:38px;height:38px;flex:none;border-radius:999px;display:grid;place-items:center;font-weight:800;font-size:14px;color:#fff;background:linear-gradient(145deg,#b91c1c,#7f1d1d);border:1px solid rgba(255,255,255,.35);box-shadow:inset 0 1px 1px rgba(255,255,255,.4);overflow:hidden;cursor:pointer;}',
      '#__cg_home2 .cg2-avatar img{width:100%;height:100%;object-fit:cover;}',
      '#__cg_home2 .cg2-banner{display:flex;gap:10px;align-items:flex-start;border-radius:16px;padding:11px 13px;margin-bottom:14px;font-size:12.5px;line-height:1.45;color:#c7d5e8;}',
      '#__cg_home2 .cg2-banner b{color:#a5f3fc;}',
      '#__cg_home2 .cg2-banner .cg2-x{margin-left:auto;flex:none;color:#93a3b8;font-size:15px;cursor:pointer;padding:0 2px;}',
      '#__cg_home2 .cg2-searchsheet{display:none;margin-bottom:14px;border-radius:18px;padding:12px;}',
      '#__cg_home2 .cg2-searchsheet.open{display:block;}',
      '#__cg_home2 .cg2-searchform{display:flex;gap:8px;}',
      '#__cg_home2 .cg2-searchinput{flex:1;min-width:0;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(10,12,16,.55);color:#fff;font-size:14px;padding:0 12px;outline:none;}',
      '#__cg_home2 .cg2-searchgo{flex:none;height:40px;padding:0 16px;border-radius:12px;border:1px solid rgba(165,243,252,.5);background:linear-gradient(135deg,rgba(103,232,249,.38),rgba(34,211,238,.20));color:#fff;font-weight:800;font-size:13px;cursor:pointer;}',
      '#__cg_home2 .cg2-hero{position:relative;display:block;border-radius:22px;overflow:hidden;height:196px;margin-bottom:14px;border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 16px 36px rgba(0,0,0,.45);text-decoration:none;color:#fff;background:linear-gradient(140deg,#7c3aed,#db2777 70%,#f59e0b 115%);}',
      '#__cg_home2 .cg2-hero img.cg2-heroimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}',
      '#__cg_home2 .cg2-heroshade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,13,18,.05),rgba(10,13,18,.45) 70%,rgba(10,13,18,.72));}',
      '#__cg_home2 .cg2-herobadge{position:absolute;top:12px;left:12px;padding:5px 10px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.12em;color:#a5f3fc;}',
      '#__cg_home2 .cg2-herobottom{position:absolute;left:12px;right:12px;bottom:12px;border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:12px;}',
      '#__cg_home2 .cg2-herotitle{font-size:16px;font-weight:800;line-height:1.25;}',
      '#__cg_home2 .cg2-herometa{font-size:11.5px;color:#a9bacd;margin-top:3px;}',
      '#__cg_home2 .cg2-track{height:5px;border-radius:999px;background:rgba(255,255,255,.18);margin-top:8px;overflow:hidden;}',
      '#__cg_home2 .cg2-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#22d3ee,#a5f3fc);box-shadow:0 0 10px rgba(34,211,238,.8);}',
      '#__cg_home2 .cg2-resume{flex:none;display:flex;align-items:center;gap:6px;padding:10px 14px;border-radius:999px;font-size:12.5px;font-weight:800;color:#06202a;background:linear-gradient(135deg,rgba(165,243,252,.95),rgba(34,211,238,.85));border:1px solid rgba(255,255,255,.6);box-shadow:inset 0 1px 1px rgba(255,255,255,.7),0 8px 20px rgba(34,211,238,.4);}',
      '#__cg_home2 .cg2-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;margin-bottom:12px;scrollbar-width:none;}',
      '#__cg_home2 .cg2-chips::-webkit-scrollbar{display:none;}',
      '#__cg_home2 .cg2-chip{flex:none;display:flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;font-size:12.5px;font-weight:700;color:#c7d5e8;text-decoration:none;}',
      '#__cg_home2 .cg2-chip.on{color:#fff;background:linear-gradient(135deg,rgba(103,232,249,.38),rgba(34,211,238,.20)),rgba(10,12,16,.45);border:1px solid rgba(165,243,252,.5);box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 6px 18px rgba(34,211,238,.3);}',
      '#__cg_home2 .cg2-sechead{display:flex;align-items:baseline;justify-content:space-between;margin:6px 2px 10px;}',
      '#__cg_home2 .cg2-sechead h2{font-size:17px;font-weight:800;letter-spacing:-.01em;}',
      '#__cg_home2 .cg2-seeall{font-size:12px;font-weight:700;color:#67e8f9;text-decoration:none;}',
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
      '#__cg_home2 .cg2-ranknum{width:30px;flex:none;text-align:center;font-size:24px;font-weight:900;font-style:italic;color:transparent;-webkit-text-stroke:1.5px rgba(103,232,249,.75);}',
      '#__cg_home2 .cg2-rankrow:first-of-type .cg2-ranknum{color:#22d3ee;-webkit-text-stroke:0;text-shadow:0 0 18px rgba(34,211,238,.6);}',
      '#__cg_home2 .cg2-thumb{width:42px;height:56px;flex:none;border-radius:10px;border:1px solid rgba(255,255,255,.28);box-shadow:0 6px 14px rgba(0,0,0,.35);object-fit:cover;background:#1e293b;}',
      '#__cg_home2 .cg2-rankrow .cg2-t{font-size:13.5px;font-weight:750;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}',
      '#__cg_home2 .cg2-rankrow .cg2-m{font-size:11px;color:#8b98a9;margin-top:2px;}',
      '#__cg_home2 .cg2-chev{margin-left:auto;flex:none;color:#67e8f9;font-size:18px;font-weight:800;}',
      '#__cg_home2 .cg2-collrow{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none;}',
      '#__cg_home2 .cg2-collrow::-webkit-scrollbar{display:none;}',
      '#__cg_home2 .cg2-coll{flex:none;width:220px;border-radius:18px;padding:12px;text-decoration:none;color:#eef4ff;}',
      '#__cg_home2 .cg2-coll .cg2-thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:9px;}',
      '#__cg_home2 .cg2-coll .cg2-thumbs img{width:100%;height:74px;object-fit:cover;border-radius:9px;border:1px solid rgba(255,255,255,.25);display:block;background:#1e293b;}',
      '#__cg_home2 .cg2-coll .cg2-t{font-size:13.5px;font-weight:800;line-height:1.3;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}',
      '#__cg_home2 .cg2-coll .cg2-m{font-size:11px;color:#8b98a9;margin-top:3px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}',
      '#__cg_home2 .cg2-dock{display:flex;justify-content:space-around;align-items:center;border-radius:24px;padding:10px 8px;margin-top:16px;position:sticky;bottom:6px;}',
      '#__cg_home2 .cg2-dockitem{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:9.5px;font-weight:700;color:#8b98a9;text-decoration:none;}',
      '#__cg_home2 .cg2-dockitem.on{color:#fff;}',
      '#__cg_home2 .cg2-dockitem .cg2-ic{width:38px;height:38px;border-radius:14px;display:grid;place-items:center;}',
      '#__cg_home2 .cg2-dockitem.on .cg2-ic{background:linear-gradient(135deg,rgba(103,232,249,.38),rgba(34,211,238,.18));border:1px solid rgba(165,243,252,.5);box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 6px 16px rgba(34,211,238,.3);color:#a5f3fc;}',
      '#__cg_home2 .cg2-skel{border-radius:18px;margin-bottom:14px;background:linear-gradient(110deg,rgba(255,255,255,.06),rgba(255,255,255,.13),rgba(255,255,255,.06));background-size:200% 100%;animation:cg2pulse 1.2s infinite linear;}',
      '@keyframes cg2pulse{to{background-position:-200% 0;}}'
    ].join('\n');

    var overlay = null;
    var tries = 0;
    var shownTries = 0;
    var enriched = false;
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

    function hideOverlay() {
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

    function scrape() {
      var data = { history: null, historyAll: [], newCh: [], popular: [], latest: [], follows: [], collections: [] };
      var secs = document.querySelectorAll('section');
      for (var i = 0; i < secs.length; i++) {
        var head = txt(secs[i].querySelector('h2,h3'));
        if (/Reading History/i.test(head)) {
          var cards = sectionCards(secs[i]);
          data.historyAll = cards;
          for (var j = 0; j < cards.length; j++) {
            if (cards[j].pct) { data.history = cards[j]; break; }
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

    function dataSig(d) {
      return [d.history ? d.history.href : '', d.historyAll.length, d.newCh.length, d.popular.length, d.latest.length, d.follows.length, d.collections.length].join('|');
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
      head.appendChild(el('div', 'cg2-mark', 'X'));
      var pill = el('div', 'cg2-searchpill cg2-glass');
      pill.appendChild(svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 15));
      pill.appendChild(el('span', '', 'Search titles, users...'));
      head.appendChild(pill);
      if (document.querySelector('.notifbell')) {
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
      overlay.appendChild(head);
      // search sheet
      var sheet = el('div', 'cg2-searchsheet cg2-glass');
      var form = el('form', 'cg2-searchform');
      var input = el('input', 'cg2-searchinput');
      input.type = 'search'; input.placeholder = 'Search titles or users...';
      var go = el('button', 'cg2-searchgo', 'Search');
      go.type = 'submit';
      form.appendChild(input); form.appendChild(go);
      sheet.appendChild(form);
      overlay.appendChild(sheet);
      pill.addEventListener('click', function () {
        sheet.classList.toggle('open');
        if (sheet.classList.contains('open')) { try { input.focus(); } catch (e) {} }
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = (input.value || '').trim();
        if (q) location.href = '/browse?q=' + encodeURIComponent(q) + '&sort=relevance%3Adesc';
      });
      // announcement from the site, dismissible
      var ann = document.querySelector('.announce');
      if (ann && txt(ann)) {
        var annText = txt(ann);
        var annItems = ann.querySelectorAll('li');
        if (annItems.length) {
          var annParts = [];
          for (var ai = 0; ai < annItems.length; ai++) {
            var at = txt(annItems[ai]);
            if (at) annParts.push(at);
          }
          if (annParts.length) annText = annParts.join(' \u2022 ');
        }
        var banner = el('div', 'cg2-banner cg2-glass');
        banner.appendChild(el('span', '', annText.slice(0, 260)));
        var x = el('span', 'cg2-x', '\u00D7');
        x.addEventListener('click', function () { banner.style.display = 'none'; });
        banner.appendChild(x);
        overlay.appendChild(banner);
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
        fill.style.width = isNaN(pctNum) ? '50%' : pctNum + '%';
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
      var histRest = d.historyAll.filter(function (c) { return !d.history || c.href !== d.history.href; });
      if (histRest.length >= 1) overlay.appendChild(railSection('Reading history', '/user?tab=history', histRest, 20));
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
      var dock = el('div', 'cg2-dock cg2-glass');
      var dockDefs = [
        ['Home', '/home', true, '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9v11h14V9"/>'],
        ['Browse', '/browse', false, '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'],
        ['Community', '/community', false, '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/>'],
        ['Profile', '/user', false, '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>']
      ];
      dockDefs.forEach(function (dd) {
        var item = el('a', 'cg2-dockitem' + (dd[2] ? ' on' : ''));
        item.href = dd[1];
        var ic = el('span', 'cg2-ic');
        ic.appendChild(svg(dd[3], 18));
        item.appendChild(ic);
        item.appendChild(el('span', '', dd[0]));
        dock.appendChild(item);
      });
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
          state = 'shown'; enriched = false; shownTries = 0; lastSig = '';
          return;
        }
        if (state === 'away') { state = 'seeking'; tries = 0; enriched = false; shownTries = 0; }
        if (state === 'shown') {
          if (enriched) return;
          shownTries++;
          var d2 = scrape();
          var sig2 = dataSig(d2);
          if (sig2 !== lastSig) {
            var keepScroll = overlay ? overlay.scrollTop : 0;
            render(d2);
            if (overlay) overlay.scrollTop = keepScroll;
            lastSig = sig2;
          }
          // lazy sections keep arriving for a while after first paint
          if (shownTries >= 60) enriched = true;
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
            enriched = false;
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

  try { initGlassUI(); } catch (e) {}
  try { initHomeRedesign(); } catch (e) {}
})();
