import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../public/scripts/analytics.js', import.meta.url), 'utf8');
const destination = 'AW-17412494065/6TS5CJul05UdEPGl9u5A';
const lead = '853c557b-0967-418c-9d0e-29b7954b8201';
function page({ads = true, stored = {}, blockedStorage = false, hostname = 'futureproofagents.com', noindex = false, project = '', search = '?gclid=click-123&email=secret@example.com', zone = 'Asia/Jerusalem'} = {}) {
  const makeElement = (tag) => ({tag, children: [], dataset: {}, setAttribute() {}, append(...children) {children.forEach(c => {c.parent = this;}); this.children.push(...children);}, remove() {this.parent.children.splice(this.parent.children.indexOf(this), 1);}});
  const listeners = {};
  const toggle = {dataset: {on: 'on', off: 'off'}};
  const document = {head: makeElement('head'), body: makeElement('body'), documentElement: {lang: 'en'},
    currentScript: {dataset: ads ? {googleAdsConversion: destination} : {}}, cookie: '',
    referrer: 'https://example.com/private?email=secret@example.com',
    querySelector: (selector) => selector.startsWith('meta') ? (noindex ? {} : null) : toggle, createElement: makeElement, addEventListener(name, callback) {listeners[name] = callback;}};
  document.body.dataset.project = project;
  const localStorage = {getItem(k) {if (blockedStorage) throw Error('blocked'); return stored[k] ?? null;}, setItem(k, v) {if (blockedStorage) throw Error('blocked'); stored[k] = v;}};
  const window = {};
  vm.runInNewContext(source, {window, document, localStorage, location: {hostname, origin: `https://${hostname}`, pathname: '/ai-for-accounting-firms/', search}, URL, URLSearchParams, Intl: {DateTimeFormat: () => ({resolvedOptions: () => ({timeZone: zone})})}});
  const commands = () => (window.dataLayer || []).map(x => Array.from(x));
  const conversions = () => commands().filter(x => x[0] === 'event' && x[1] === 'conversion');
  return {window, document, stored, commands, conversions, toggle, listeners};
}

const events = (p, name) => p.commands().filter(x => x[0] === 'event' && x[1] === name).map(x => x[2]);
const click = (p, anchor) => p.listeners.click({target: {closest: () => ({dataset: {}, hasAttribute: () => false, ...anchor})}});

test('measurement starts on the first visit without a banner', () => {
  const p = page();
  assert.equal(p.document.body.children.length, 0);
  assert.equal(p.document.head.children.filter(x => x.tag === 'script').length, 1);
  assert.equal(p.commands().some(x => x[0] === 'config' && x[1] === 'G-MSW885P1MB'), true);
  assert.equal(p.conversions().length, 0);
});

test('a saved lead emits one conversion, with no contact data or invented value', () => {
  const p = page();
  assert.equal(p.window.fpGoogleAdsLead(''), false);
  assert.equal(p.window.fpGoogleAdsLead('someone@example.com'), false);
  assert.equal(p.window.fpGoogleAdsLead(lead), true);
  assert.equal(p.window.fpGoogleAdsLead(lead), false);
  assert.equal(p.conversions().length, 1);
  const event = p.conversions()[0][2];
  assert.equal(event.send_to, destination);
  assert.equal(event.transaction_id, lead);
  assert.equal(event.value, 0);
  assert.equal(event.page_location, 'https://futureproofagents.com/ai-for-accounting-firms/?gclid=click-123');
  assert.equal(event.page_referrer, 'https://example.com');
  assert.equal(JSON.stringify(p.commands()).includes('secret@example.com'), false);
  p.window.fpAnalytics('generate_lead');
  assert.equal(events(p, 'generate_lead')[0].send_to, 'G-MSW885P1MB');
});

test('turning measurement off stops events, including after reload, and can be reversed', () => {
  const p = page();
  assert.equal(p.toggle.textContent, 'on');
  p.toggle.onclick();
  assert.equal(p.toggle.textContent, 'off');
  assert.equal(p.window['ga-disable-G-MSW885P1MB'], true);
  p.window.fpAnalytics('generate_lead');
  assert.equal(events(p, 'generate_lead').length, 0);
  assert.equal(p.window.fpGoogleAdsLead(lead), false);
  const reloaded = page({stored: p.stored});
  assert.equal(reloaded.document.head.children.some(x => x.tag === 'script'), false);
  assert.equal(reloaded.window.fpGoogleAdsLead(lead), false);
  reloaded.toggle.onclick();
  assert.equal(reloaded.window.fpGoogleAdsLead(lead), true);
});

test('someone who declined on the old banner stays opted out', () => {
  const p = page({stored: {'fp-analytics-consent-v1': 'denied'}});
  assert.equal(p.document.head.children.some(x => x.tag === 'script'), false);
  p.window.fpAnalytics('whatsapp_click');
  assert.equal(events(p, 'whatsapp_click').length, 0);
  const adsOnly = page({stored: {'fp-analytics-consent-v1': 'granted', 'fp-ads-measurement-consent-v1': 'denied'}});
  assert.equal(adsOnly.window.fpGoogleAdsLead(lead), false);
});

test('other pages and non-production/private pages cannot emit this Ads conversion', () => {
  const p = page({ads: false});
  assert.equal(p.window.fpGoogleAdsLead(lead), false);
  assert.equal(p.commands().some(x => x[0] === 'config' && x[1].startsWith('AW-')), false);
  assert.equal(page({hostname: 'localhost'}).window.fpAnalytics, undefined);
  assert.equal(page({noindex: true}).window.fpAnalytics, undefined);
});

test('measurement and the off switch work when browser storage is blocked', () => {
  const p = page({blockedStorage: true});
  assert.equal(p.window.fpGoogleAdsLead(lead), true);
  p.toggle.onclick();
  assert.equal(p.window.fpGoogleAdsLead('953c557b-0967-418c-9d0e-29b7954b8201'), false);
});

test('campaign source reaches GA4, while other query values do not', () => {
  const config = (search) => page({ads: false, search}).commands().find(x => x[0] === 'config')[2].page_location;
  assert.equal(config('?utm_source=chatgpt.com&email=secret@example.com'), 'https://futureproofagents.com/ai-for-accounting-firms/?utm_source=chatgpt.com');
  assert.equal(config('?utm_source=secret@example.com&utm_content=private-prospect'), 'https://futureproofagents.com/ai-for-accounting-firms/');
});

test('WhatsApp CTAs are counted with their approved page context only', () => {
  const p = page({ads: false, project: 'construction-document-workflows'});
  click(p, {href: 'https://wa.me/972526414555?text=private', dataset: {leadCta: 'hero'}, hasAttribute: name => name === 'data-lead-cta'});
  for (const name of ['whatsapp_click', 'lead_cta_click']) {
    const [event] = events(p, name);
    assert.equal(event.project_slug, 'construction-document-workflows');
    assert.equal(event.icp, 'construction');
    assert.equal(event.cta_location, 'hero');
  }
  p.window.fpAnalytics('generate_lead', {email: 'private@example.com', utm_content: 'private-prospect-reference', cta_location: 'unapproved-value'});
  for (const secret of ['text=private', 'private@example.com', 'private-prospect-reference', 'unapproved-value']) assert.equal(JSON.stringify(p.commands()).includes(secret), false);
});

test('consulting requests and other clicks are logged without query values or addresses', () => {
  const p = page({ads: false});
  p.window.fpAnalytics('consulting_request');
  assert.equal(events(p, 'consulting_request').length, 1);
  click(p, {href: 'https://futureproofagents.com/blog/?q=secret#top'});
  click(p, {href: 'mailto:secret@example.com'});
  click(p, {});
  assert.equal(events(p, 'site_click').map(x => x.click_target).join(' '), '/blog/#top mailto: button');
  assert.equal(JSON.stringify(p.commands()).includes('secret'), false);
});

test('sector pages retain the correct ICP without contact data in analytics', () => {
  for (const [slug, icp] of [['immigration-case-operations', 'immigration_law'], ['personal-injury-care-coordination', 'pi_care_coordination'], ['distributor-order-intake', 'distribution'], ['maintenance-renewals-repair-quotes', 'maintenance_services'], ['fund-investor-relations', 'fund_ir']]) {
    const p = page({ads: false, project: slug});
    p.window.fpAnalytics('lead_form_start', {email: 'private@example.com', challenge: 'Private case details'});
    const event = p.commands().find(x => x[1] === 'lead_form_start')[2];
    assert.equal(event.project_slug, slug);
    assert.equal(event.icp, icp);
    assert.equal(JSON.stringify(p.commands()).includes('private@example.com'), false);
    assert.equal(JSON.stringify(p.commands()).includes('Private case details'), false);
    assert.equal(p.conversions().length, 0);
  }
});

const press = (p, label) => p.document.body.children[0].children.find(x => x.tag === 'button' && x.textContent === label).onclick();
const loaded = (p) => p.document.head.children.some(x => x.tag === 'script');

test('European visitors are asked first and nothing loads before they agree', () => {
  for (const zone of ['Europe/Berlin', 'Europe/London', 'Atlantic/Reykjavik', 'Asia/Nicosia', undefined]) {
    const p = page({zone: zone ?? ''});
    assert.equal(p.document.body.children.length, 1);
    p.window.fpAnalytics('whatsapp_click');
    assert.equal(loaded(p), false);
    assert.equal(events(p, 'whatsapp_click').length, 0);
    assert.equal(p.window.fpGoogleAdsLead(lead), false);
    press(p, 'Allow');
    assert.equal(p.document.body.children.length, 0);
    assert.equal(loaded(p), true);
    assert.equal(p.window.fpGoogleAdsLead(lead), true);
  }
});

test('a European choice is remembered', () => {
  const no = page({zone: 'Europe/Paris'});
  press(no, 'No thanks');
  const again = page({zone: 'Europe/Paris', stored: no.stored});
  assert.equal(again.document.body.children.length, 0);
  assert.equal(loaded(again), false);
  const yes = page({zone: 'Europe/Paris'});
  press(yes, 'Allow');
  const back = page({zone: 'Europe/Paris', stored: yes.stored});
  assert.equal(back.document.body.children.length, 0);
  assert.equal(loaded(back), true);
});

test('visitors outside Europe see no banner', () => {
  for (const zone of ['Asia/Jerusalem', 'America/New_York', 'Asia/Tokyo']) {
    const p = page({zone});
    assert.equal(p.document.body.children.length, 0);
    assert.equal(loaded(p), true);
  }
});
