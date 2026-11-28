'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');

function page(file) {
  return fs.readFileSync(file, 'utf8');
}

var landing = [
  'commercial-grounds-maintenance.html',
  'landscaping.html'
];

test('each landing page has one Google tag and posts to Formspree', function () {
  landing.forEach(function (file) {
    var html = page(file);
    var tags = html.match(/googletagmanager\.com\/gtag\/js\?id=G-22CTG1LGFH/g) || [];
    assert.equal(tags.length, 1, file);
    assert.equal((html.match(/G-[A-Z0-9]+/g) || []).filter(function (id) { return id !== 'G-22CTG1LGFH'; }).length, 0);
    assert.equal((html.match(/xnjljokj/g) || []).length, 1, file + ' form endpoint');
    assert.equal((html.match(/id="quote-form"/g) || []).length, 1);
    assert.equal((html.match(/id="service"/g) || []).length, 1);
    assert.ok((html.match(/href="tel:\+447469237953"/g) || []).length >= 2, file);
    assert.equal(html.indexOf('LocalBusiness'), -1, file + ' should not repeat the business schema');
    assert.equal(html.indexOf('js/analytics.js') !== -1, true);
    assert.equal(html.indexOf('js/main.js') !== -1, true);
  });
});

test('commercial page headline, canonical and survey fields', function () {
  var html = page('commercial-grounds-maintenance.html');
  assert.equal(html.indexOf('https://ehwlandscapes.com/commercial-grounds-maintenance') !== -1, true);
  assert.equal(html.indexOf('>Commercial Grounds Maintenance in Hampshire<') !== -1, true);
  ['organisation', 'location', 'site_type', 'message'].forEach(function (name) {
    assert.equal(html.indexOf('name="' + name + '"') !== -1, true, name);
  });
  assert.equal(html.indexOf('Request a Site Survey') !== -1, true);
});

test('landscaping page groups fencing and garden work under one service', function () {
  var html = page('landscaping.html');
  assert.equal(html.indexOf('https://ehwlandscapes.com/landscaping') !== -1, true);
  assert.equal(html.indexOf('Request a Landscaping Quote') !== -1, true);
  assert.equal(html.indexOf('value="landscaping" selected') !== -1, true);
  [
    'fence-driveway-before.jpg',
    'fence-driveway-after.jpg',
    'mulch-bed-before.jpg',
    'mulch-bed-after.jpg'
  ].forEach(function (image) {
    assert.equal(html.indexOf(image) !== -1, true, image);
  });
});

test('homepage places one landscaping gallery directly after hedge cutting', function () {
  var html = page('index.html');
  var hedge = html.indexOf('>Hedge Cutting &amp; Topiary<');
  var landscaping = html.indexOf('<h3 class="gallery-heading reveal">Landscaping</h3>');
  var lawns = html.indexOf('>Lawn Mowing &amp; Care<');
  assert.ok(hedge !== -1 && landscaping > hedge && lawns > landscaping);
  assert.equal((html.match(/<h3 class="gallery-heading reveal">Landscaping<\/h3>/g) || []).length, 1);
});

test('homepage feature uses the completed fence photograph', function () {
  var html = page('index.html');
  assert.equal(html.indexOf('landscaping/fence-side-after.jpg') !== -1, true);
  assert.equal(html.indexOf('gardens/garden-roses.jpg'), -1);
});

test('removed greenhouse patio job is no longer referenced', function () {
  ['index.html', 'landscaping.html', 'sitemap.xml'].forEach(function (file) {
    var contents = page(file);
    assert.equal(contents.indexOf('patio-before.jpg'), -1, file);
    assert.equal(contents.indexOf('patio-after.jpg'), -1, file);
  });
});

test('sitemap lists commercial and landscaping pages once', function () {
  var xml = page('sitemap.xml');
  assert.equal((xml.match(/commercial-grounds-maintenance/g) || []).length, 1);
  assert.equal((xml.match(/ehwlandscapes\.com\/landscaping/g) || []).length, 1);
  assert.equal((xml.match(/garden-fencing/g) || []).length, 0);
});
