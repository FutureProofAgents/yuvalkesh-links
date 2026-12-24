/* Public-page measurement is on by default; visitors can turn it off on /terms/#measurement. Never send form values to Google. */
(() => {
  if (location.hostname !== 'futureproofagents.com' || window.fpAnalytics) return;
  if (document.querySelector('meta[name="robots"][content*="noindex"]')) return;
  const id = 'G-MSW885P1MB';
  const key = 'fp-analytics-consent-v1';
  const adsKey = 'fp-ads-measurement-consent-v1';
  const adsConversion = document.currentScript?.dataset.googleAdsConversion || '';
  const hasAds = /^AW-\d+\/[A-Za-z0-9_-]+$/.test(adsConversion);
  const adsId = hasAds ? adsConversion.split('/')[0] : '';
  const he = document.documentElement.lang === 'he';
  const ja = document.documentElement.lang === 'ja';
  let enabled = false;
  let loaded = false;
  let analyticsConfigured = false;
  let adsConfigured = false;
  let adsEnabled = false;
  const sentLeads = new Set();
  const saved = (storageKey) => { try { return localStorage.getItem(storageKey); } catch { return null; } };
  const pageReferrer = (() => { try { return new URL(document.referrer).origin; } catch { return ''; } })();
  // Only Google's click IDs are useful to Ads; exclude arbitrary query data.
  const adsPage = new URL(location.origin + location.pathname);
  for (const name of ['gclid', 'gbraid', 'wbraid']) {
    const value = new URLSearchParams(location.search).get(name);
    if (value && /^[A-Za-z0-9_.-]{1,300}$/.test(value)) adsPage.searchParams.set(name, value);
  }
  // Keep campaign source tags (ChatGPT adds utm_source=chatgpt.com); drop every other query value.
  const analyticsPage = new URL(location.origin + location.pathname);
  for (const name of ['utm_source', 'utm_medium', 'utm_campaign']) {
    const value = new URLSearchParams(location.search).get(name);
    if (value && /^[\p{L}\p{N} _.-]{1,100}$/u.test(value)) analyticsPage.searchParams.set(name, value);
  }
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  gtag('set', 'ads_data_redaction', true);
  function loadTag() {
    if (loaded) return;
    loaded = true;
    gtag('js', new Date());
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }
  function enable() {
    enabled = true;
    window['ga-disable-' + id] = false;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    loadTag();
    if (analyticsConfigured) return;
    analyticsConfigured = true;
    gtag('config', id, {
      page_location: analyticsPage.href,
      page_referrer: pageReferrer,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
  }
  function enableAds() {
    if (!hasAds) return;
    adsEnabled = true;
    gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied' });
    loadTag();
    if (adsConfigured) return;
    adsConfigured = true;
    gtag('config', adsId, {
      page_location: adsPage.href, page_referrer: pageReferrer,
      allow_enhanced_conversions: false, allow_ad_personalization_signals: false
    });
  }
  function disable() {
    enabled = false;
    window['ga-disable-' + id] = true;
    gtag('consent', 'update', { analytics_storage: 'denied' });
    if (hasAds) {
      adsEnabled = false;
      gtag('consent', 'update', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    }
    for (const cookie of document.cookie.split(';')) {
      const name = cookie.split('=')[0].trim();
      if (!/^_ga(?:_|$)/.test(name) && !(hasAds && /^_gcl_/.test(name))) continue;
      for (const domain of ['', '; domain=' + location.hostname, '; domain=.' + location.hostname]) {
        document.cookie = name + '=; Max-Age=0; path=/' + domain + '; SameSite=Lax';
      }
    }
  }
  const allowed = new Set(['whatsapp_click', 'booking_click', 'newsletter_signup', 'lead_cta_click', 'lead_form_start', 'lead_form_step', 'lead_form_error', 'generate_lead', 'consulting_request', 'site_click']);
  const projectIcps = { 'executive-search-intelligence-japan': 'executive_search', 'distributor-order-intake': 'distribution', 'maintenance-renewals-repair-quotes': 'maintenance_services', 'fund-investor-relations': 'fund_ir', 'construction-document-workflows': 'construction', 'accounting-client-operations': 'accounting', 'real-estate-document-review': 'property_law', 'executive-search-intelligence': 'executive_search', 'immigration-case-operations': 'immigration_law', 'personal-injury-care-coordination': 'pi_care_coordination' };
  window.fpAnalytics = (event, metadata = {}) => {
    if (!enabled || !allowed.has(event)) return;
    const project = document.body.dataset.project;
    const context = Object.hasOwn(projectIcps, project) ? { project_slug: project, icp: projectIcps[project] } : {};
    if (['nav', 'hero', 'pilot'].includes(metadata.cta_location)) context.cta_location = metadata.cta_location;
    if (event === 'site_click') context.click_target = metadata.click_target;
    gtag('event', event, { send_to: id, page_path: location.pathname, language: ja ? 'ja' : he ? 'he' : 'en', ...context, transport_type: 'beacon' });
  };
  window.fpGoogleAdsLead = (leadId) => {
    if (!adsEnabled || typeof leadId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId) || sentLeads.has(leadId)) return false;
    gtag('event', 'conversion', {
      send_to: adsConversion, transaction_id: leadId, value: 0, currency: 'USD',
      page_location: adsPage.href, page_referrer: pageReferrer
    });
    sentLeads.add(leadId);
    return true;
  };
  document.addEventListener('click', (event) => {
    const el = event.target.closest?.('a[href],button');
    if (!el) return;
    if (!el.href) { window.fpAnalytics('site_click', { click_target: 'button' }); return; }
    let u; try { u = new URL(el.href); } catch { return; }
    const place = { cta_location: el.dataset.leadCta };
    if (u.hostname === 'wa.me') window.fpAnalytics('whatsapp_click', place);
    else if (['calendar.app.google', 'calendly.com', 'cal.com'].includes(u.hostname)) window.fpAnalytics('booking_click', place);
    // Paths and host names only: never query values, link text or mail addresses.
    else window.fpAnalytics('site_click', { click_target: u.origin === location.origin ? u.pathname + u.hash : u.hostname || u.protocol });
    if (el.hasAttribute('data-lead-cta')) window.fpAnalytics('lead_cta_click', place);
  });
  function choose(value) {
    try { localStorage.setItem(key, value); localStorage.setItem(adsKey, value); } catch { /* choice still applies to this page */ }
    if (value === 'granted') { enable(); enableAds(); } else { disable(); }
  }
  // A visitor who said no, on the old banner or on the privacy page, stays opted out.
  if (saved(key) !== 'denied') {
    enable();
    if (saved(adsKey) !== 'denied') enableAds();
  }
  const toggle = document.querySelector('[data-measurement-toggle]');
  if (toggle) {
    const label = () => { toggle.textContent = enabled ? toggle.dataset.on : toggle.dataset.off; };
    toggle.onclick = () => { choose(enabled ? 'denied' : 'granted'); label(); };
    label();
  }
})();
