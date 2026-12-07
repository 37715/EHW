'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var vm = require('node:vm');
var path = require('node:path');
var pages = ['index.html', 'hedge-cutting.html', 'landscaping.html', 'commercial-grounds-maintenance.html'];

// Node has no DOM. These small elements expose the DOM boundaries used by the
// real inline scripts and analytics.js; Google network calls stay in dataLayer.
function loadPage(file, stored, storageBlocked) {
  var html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  var elements = {};
  function element(id) {
    var classes = new Set();
    var attrs = {};
    var listeners = {};
    return {
      id: id, hidden: false,
      classList: { add: v => classes.add(v), remove: v => classes.delete(v), contains: v => classes.has(v) },
      setAttribute: function (k, v) { attrs[k] = v; if (k === 'hidden') this.hidden = true; },
      removeAttribute: function (k) { delete attrs[k]; if (k === 'hidden') this.hidden = false; },
      getAttribute: k => attrs[k],
      focus: function () { doc.activeElement = this; },
      addEventListener: function (k, f) { (listeners[k] ||= []).push(f); },
      fire: function (k, event) { (listeners[k] || []).forEach(f => f(event)); },
      querySelector: s => elements[s.slice(1)],
      appendChild: child => { elements[child.id] = child; }
    };
  }
  for (var match of html.matchAll(/\bid="([^"]+)"/g)) elements[match[1]] = element(match[1]);
  var footer = element('footer');
  var doc = element('document');
  doc.body = element('body');
  doc.documentElement = element('html');
  doc.readyState = 'loading';
  doc.getElementById = id => elements[id] || null;
  doc.querySelector = s => s === '.footer-nav' ? footer : elements[s.slice(1)];
  doc.createElement = () => element('');
  var storage = { getItem: () => stored || null, setItem: (k, v) => { stored = v; } };
  var navigation = [];
  var location = {};
  Object.defineProperty(location, 'href', { get: () => navigation.at(-1) || '', set: href => navigation.push(href) });
  var context = { document: doc, setTimeout, clearTimeout, location };
  context.window = context;
  if (storageBlocked) Object.defineProperty(context, 'localStorage', { get: () => { throw new Error('storage blocked'); } });
  else context.localStorage = storage;
  vm.createContext(context);
  for (var script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/application\/ld\+json/.test(script[1])) continue;
    var src = /src="([^"]+)"/.exec(script[1]);
    if (!src) vm.runInContext(script[2], context, { filename: file });
    else if (src[1] === 'js/analytics.js') vm.runInContext(fs.readFileSync(path.join(__dirname, 'analytics.js'), 'utf8'), context, { filename: 'analytics.js' });
  }
  return { context, doc, elements, navigation, start: () => doc.fire('DOMContentLoaded'), stored: () => stored };
}

for (var file of pages) {
  test(file + ': Analytics initializes and remembers rejected consent', function () {
    var page = loadPage(this.name.split(':')[0], 'denied');
    assert.doesNotThrow(page.start);
    assert.equal(page.elements['cookie-bar'].hidden, true);
    assert.ok(page.elements['cookie-settings'], 'consent can be changed from the footer');
  });
}

test('a new visitor can accept, reopen and reject analytics cookies', function () {
  var page = loadPage('index.html');
  page.start();
  var bar = page.elements['cookie-bar'];
  assert.equal(bar.hidden, false);
  page.elements['cookie-accept'].fire('click');
  assert.equal(page.stored(), 'granted');
  assert.equal(bar.hidden, true);
  page.elements['cookie-settings'].fire('click');
  assert.equal(bar.hidden, false);
  assert.equal(page.doc.documentElement.classList.contains('cookies-chosen'), false);
  page.elements['cookie-reject'].fire('click');
  assert.equal(page.stored(), 'denied');
  assert.equal(bar.hidden, true);
  var updates = page.context.dataLayer.filter(x => x[0] === 'consent' && x[1] === 'update');
  assert.deepEqual(Array.from(updates, x => x[2].analytics_storage), ['granted', 'denied']);
  assert.ok(updates.every(x => x[2].ad_storage === 'denied' && x[2].ad_user_data === 'denied' && x[2].ad_personalization === 'denied'));
});

test('blocked localStorage does not break consent controls', function () {
  var page = loadPage('hedge-cutting.html', null, true);
  assert.doesNotThrow(page.start);
  assert.doesNotThrow(() => page.elements['cookie-reject'].fire('click'));
  assert.equal(page.elements['cookie-bar'].hidden, true);
});

test('a phone link records one call event and navigates once', function () {
  var page = loadPage('landscaping.html');
  page.start();
  var prevented = false;
  var link = { getAttribute: () => 'tel:+447469237953' };
  var event = { button: 0, preventDefault: () => { prevented = true; }, target: { nodeType: 1, closest: () => link } };
  page.doc.fire('click', event);
  var calls = page.context.dataLayer.filter(x => x[0] === 'event' && x[1] === 'click_to_call');
  assert.equal(calls.length, 1);
  assert.equal(prevented, true);
  calls[0][2].event_callback();
  calls[0][2].event_callback();
  assert.equal(page.context.location.href, 'tel:+447469237953');
  assert.deepEqual(page.navigation, ['tel:+447469237953']);
});

test('reopened consent controls receive keyboard focus and return it on dismissal', function () {
  var page = loadPage('index.html', 'granted');
  page.start();
  var settings = page.elements['cookie-settings'];
  settings.focus();
  settings.fire('click');
  assert.equal(page.doc.activeElement, page.elements['cookie-accept']);
  page.elements['cookie-reject'].fire('click');
  assert.equal(page.doc.activeElement, settings);
});
