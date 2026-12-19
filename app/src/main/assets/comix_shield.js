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
    if (el.id === '__comix_shield_css' || el.id === '__comix_glass_css') return false;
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
   * bottom bar, progress segments, chapter nav) and injects an
   * auto-scroll toggle plus a page scrubber into them. Prev/next
   * chapter and tap show/hide stay with the site's own controls.
   * Everything here is fail-safe: a broken selector or DOM change must
   * never take the ad blocker above down with it.
   */
  function initGlassUI() {
    var GLASS_CSS = [
      'body.__cg-ui .topnav,body.__cg-title .topnav,body.__cg-community .topnav,body.__cg-profile .topnav{position:sticky !important;top:8px !important;left:12px !important;right:12px !important;width:auto !important;z-index:900 !important;margin:10px 12px 0 !important;border-radius:18px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.08) 45%, rgba(255,255,255,.04) 70%, rgba(255,255,255,.10)) !important;-webkit-backdrop-filter:blur(18px) saturate(180%) brightness(1.06) !important;backdrop-filter:blur(18px) saturate(180%) brightness(1.06) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), inset 0 -1px 1px rgba(255,255,255,.08), 0 10px 34px rgba(0,0,0,.38) !important;}',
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
      'body.__cg-reader .rpage-floatctl__btn.__cg-on{background:linear-gradient(135deg, rgba(103,232,249,.75), rgba(34,211,238,.45)) !important;border-color:rgba(255,255,255,.65) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.75), 0 6px 20px rgba(34,211,238,.45) !important;}',
      'body.__cg-reader .rpage-bottombar{background:linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,.05)), rgba(10,12,16,.42) !important;-webkit-backdrop-filter:blur(16px) saturate(170%) !important;backdrop-filter:blur(16px) saturate(170%) !important;border-top:1px solid rgba(255,255,255,.30) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35), 0 -8px 28px rgba(0,0,0,.35) !important;}',
      'body.__cg-reader .rpage-bottombar .rpage-iconbtn,body.__cg-reader .rpage-zoom__btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)) !important;-webkit-backdrop-filter:blur(10px) saturate(160%) !important;backdrop-filter:blur(10px) saturate(160%) !important;border:1px solid rgba(255,255,255,.32) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 4px 14px rgba(0,0,0,.3) !important;color:#fff !important;}',
      'body.__cg-reader .rpage-progress__seg.is-active{background:#22d3ee !important;box-shadow:0 0 10px rgba(34,211,238,.95) !important;}',
      'body.__cg-reader .rpage-chap-ending__nav-btn{border-radius:999px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07)), rgba(10,12,16,.38) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.38) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.55), 0 6px 20px rgba(0,0,0,.35) !important;color:#fff !important;}',
      'body.__cg-reader .social-share__btn{border-radius:14px !important;background:linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.07) 50%, rgba(255,255,255,.12)) !important;-webkit-backdrop-filter:blur(12px) saturate(160%) !important;backdrop-filter:blur(12px) saturate(160%) !important;border:1px solid rgba(255,255,255,.28) !important;box-shadow:inset 0 1px 1px rgba(255,255,255,.5), 0 6px 18px rgba(0,0,0,.35) !important;}',
      'body.__cg-reader .__cg-scrubwrap{flex:1 1 auto;min-width:96px;display:flex;align-items:center;gap:10px;padding:0 6px;margin:0 4px;box-sizing:border-box;}',
      'body.__cg-reader .__cg-scrub{flex:1 1 auto;height:24px;display:flex;align-items:center;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;}',
      'body.__cg-reader .__cg-scrub-track{position:relative;flex:1 1 auto;height:5px;border-radius:999px;background:rgba(255,255,255,.28);box-shadow:inset 0 1px 2px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.25);}',
      'body.__cg-reader .__cg-scrub-fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:999px;background:linear-gradient(90deg, #22d3ee, #a5f3fc);box-shadow:0 0 10px rgba(34,211,238,.8);}',
      'body.__cg-reader .__cg-scrub-knob{position:absolute;top:50%;left:0;width:16px;height:16px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 35% 30%, #ffffff, #dbeafe 65%, #93c5fd);border:1px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.45), 0 0 10px rgba(103,232,249,.7);}',
      'body.__cg-reader .__cg-pageind{font-size:12px;font-weight:800;color:#eaf6ff;white-space:nowrap;text-shadow:0 1px 6px rgba(0,0,0,.5);}',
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
      'body.__cg-profile .nrow__poster{border-radius:10px !important;border:1px solid rgba(255,255,255,.28) !important;}'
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

    var SVG_PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 5l7 7-7 7zM13 5l7 7-7 7z"/></svg>';
    var SVG_PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
    var autoOn = false;
    var autoRaf = null;
    var autoLast = 0;
    var pageRaf = false;

    function getTotalPages() {
      var segs = document.querySelectorAll('.rpage-progress__seg');
      if (segs.length) return segs.length;
      return document.querySelectorAll('.rpage-page').length || 1;
    }

    function getCurrentPageIndex() {
      var segs = document.querySelectorAll('.rpage-progress__seg');
      for (var i = 0; i < segs.length; i++) {
        if (segs[i].classList.contains('is-active')) return i;
      }
      var pages = document.querySelectorAll('.rpage-page');
      var y = window.innerHeight * 0.4;
      var best = 0;
      for (var j = 0; j < pages.length; j++) {
        if (pages[j].getBoundingClientRect().top <= y) best = j;
        else break;
      }
      return best;
    }

    function goToPage(idx) {
      var segs = document.querySelectorAll('.rpage-progress__seg');
      if (segs[idx]) {
        segs[idx].click();
        return;
      }
      var pages = document.querySelectorAll('.rpage-page');
      if (pages[idx]) pages[idx].scrollIntoView();
    }

    function updatePageIndicator() {
      var wrap = document.querySelector('.__cg-scrubwrap');
      if (!wrap) return;
      var total = getTotalPages();
      var idx = Math.min(getCurrentPageIndex(), Math.max(0, total - 1));
      var cur = idx + 1;
      var pct = total <= 1 ? 100 : (idx / (total - 1)) * 100;
      var fill = wrap.querySelector('.__cg-scrub-fill');
      if (fill) fill.style.width = pct + '%';
      var knob = wrap.querySelector('.__cg-scrub-knob');
      if (knob) knob.style.left = pct + '%';
      var lab = wrap.querySelector('.__cg-pageind');
      if (lab) lab.textContent = cur + ' / ' + total;
      var scrub = wrap.querySelector('.__cg-scrub');
      if (scrub) {
        scrub.setAttribute('aria-valuemax', String(total));
        scrub.setAttribute('aria-valuenow', String(cur));
      }
    }

    function schedulePageUpdate() {
      if (pageRaf) return;
      pageRaf = true;
      requestAnimationFrame(function () {
        pageRaf = false;
        try {
          if (isReaderRoute()) updatePageIndicator();
        } catch (e) {}
      });
    }

    function atBottom() {
      var doc = document.documentElement;
      var h = Math.max(doc ? doc.scrollHeight : 0, document.body ? document.body.scrollHeight : 0);
      return window.scrollY + window.innerHeight >= h - 8;
    }

    function autoStep(ts) {
      if (!autoOn) return;
      if (autoLast) window.scrollBy(0, 170 * ((ts - autoLast) / 1000));
      autoLast = ts;
      if (atBottom()) {
        setAutoScroll(false);
        return;
      }
      autoRaf = requestAnimationFrame(autoStep);
    }

    function setAutoScroll(on) {
      autoOn = on;
      var b = document.querySelector('.__cg-auto-btn');
      if (b) {
        b.classList.toggle('__cg-on', on);
        b.innerHTML = on ? SVG_PAUSE : SVG_PLAY;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (autoRaf) {
        cancelAnimationFrame(autoRaf);
        autoRaf = null;
      }
      if (on) {
        autoLast = 0;
        autoRaf = requestAnimationFrame(autoStep);
      }
    }

    function ensureReaderExtras() {
      if (!document.querySelector('.__cg-auto-btn')) {
        var host = document.querySelector('.rpage-floatctl__col') || document.querySelector('.rpage-floatctl');
        if (host) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'rpage-floatctl__btn __cg-auto-btn';
          btn.setAttribute('aria-label', 'Auto-scroll');
          btn.setAttribute('aria-pressed', autoOn ? 'true' : 'false');
          btn.title = 'Auto-scroll';
          btn.innerHTML = autoOn ? SVG_PAUSE : SVG_PLAY;
          if (autoOn) btn.classList.add('__cg-on');
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            setAutoScroll(!autoOn);
          });
          btn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
          host.appendChild(btn);
        }
      }
      var controls = document.querySelector('.rpage-bottombar__controls');
      if (controls && !controls.querySelector('.__cg-scrubwrap')) {
        var wrap = document.createElement('div');
        wrap.className = '__cg-scrubwrap';
        wrap.innerHTML = '<div class="__cg-scrub" role="slider" aria-label="Page progress" aria-valuemin="1" aria-valuemax="1" aria-valuenow="1"><div class="__cg-scrub-track"><div class="__cg-scrub-fill"></div><div class="__cg-scrub-knob"></div></div></div><span class="__cg-pageind">1 / 1</span>';
        var scrub = wrap.querySelector('.__cg-scrub');
        var track = wrap.querySelector('.__cg-scrub-track');
        var scrubbing = false;
        function scrubTo(clientX) {
          var r = track.getBoundingClientRect();
          if (r.width <= 0) return;
          var ratio = (clientX - r.left) / r.width;
          ratio = Math.max(0, Math.min(1, ratio));
          goToPage(Math.round(ratio * Math.max(0, getTotalPages() - 1)));
        }
        scrub.addEventListener('pointerdown', function (e) {
          scrubbing = true;
          try { scrub.setPointerCapture(e.pointerId); } catch (err) {}
          e.preventDefault();
          e.stopPropagation();
          scrubTo(e.clientX);
        });
        scrub.addEventListener('pointermove', function (e) {
          if (scrubbing) scrubTo(e.clientX);
        });
        scrub.addEventListener('pointerup', function () { scrubbing = false; });
        scrub.addEventListener('pointercancel', function () { scrubbing = false; });
        controls.insertBefore(wrap, controls.firstChild);
      }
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

    function syncGlassUI() {
      if (!document.body) return;
      var home = isHomeRoute();
      var reader = isReaderRoute();
      var title = isTitleRoute();
      var browse = isBrowseRoute();
      var community = isCommunityRoute();
      var profile = isProfileRoute();
      var global = home || title || browse || community || profile;
      document.body.classList.toggle('__cg-ui', home);
      document.body.classList.toggle('__cg-reader', reader);
      document.body.classList.toggle('__cg-title', title);
      document.body.classList.toggle('__cg-browse', browse);
      document.body.classList.toggle('__cg-community', community);
      document.body.classList.toggle('__cg-global', global);
      document.body.classList.toggle('__cg-profile', profile);
      injectGlassCss();
      if (searchUserClosed) {
        var sc = document.querySelector('.search.is-mobile-open');
        if (sc) sc.classList.remove('is-mobile-open');
      }
      if (global) tagProfileMenu();
      if (profile) tagProfileExtras();
      if (home) tagChipsAndRings();
      if (title) tagCurrentChapterRows();
      if (reader) {
        ensureReaderExtras();
        updatePageIndicator();
      } else if (autoOn) {
        setAutoScroll(false);
      }
    }

    var uiTimer = null;
    function scheduleGlassSync() {
      if (uiTimer) return;
      uiTimer = setTimeout(function () {
        uiTimer = null;
        try { syncGlassUI(); } catch (e) {}
      }, 120);
    }

    function startGlassObserver() {
      var root = document.documentElement;
      if (!root) {
        setTimeout(startGlassObserver, 0);
        return;
      }
      var mo = new MutationObserver(function () { scheduleGlassSync(); });
      mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      try { syncGlassUI(); } catch (e) {}
    }

    window.addEventListener('popstate', scheduleGlassSync);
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
    window.addEventListener('scroll', schedulePageUpdate, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!autoOn) return;
      var t = e.target;
      if (t && t.closest && t.closest('.__cg-scrubwrap')) return;
      setAutoScroll(false);
    }, { passive: true });
    window.addEventListener('wheel', function (e) {
      if (!autoOn) return;
      var t = e.target;
      if (t && t.closest && t.closest('.__cg-scrubwrap')) return;
      setAutoScroll(false);
    }, { passive: true });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', scheduleGlassSync);
    }
    startGlassObserver();
  }
  try { initGlassUI(); } catch (e) {}
})();
