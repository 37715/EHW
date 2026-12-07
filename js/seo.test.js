'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const base = 'https://ehwlandscapes.com/';
const files = fs.readdirSync(root).filter(file => file.endsWith('.html'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sitemap = read('sitemap.xml');
const entries = Array.from(sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g), m => m[1]);

test('every public page has one canonical URL and appears once in the sitemap', () => {
  const urls = entries.map(entry => /<loc>([^<]+)<\/loc>/.exec(entry)[1]);
  assert.equal(new Set(urls).size, urls.length);
  for (const file of files) {
    const html = read(file);
    const expected = base + (file === 'index.html' ? '' : file.replace(/\.html$/, ''));
    const canonicals = Array.from(html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/g), m => m[1]);
    assert.deepEqual(canonicals, [expected], file);
    assert.ok(urls.includes(expected), file + ' is discoverable through the sitemap');
    assert.ok(!/<meta[^>]+content="[^"]*noindex/.test(html), file);
  }
  assert.equal(urls.length, files.length, 'no removed or duplicate pages in the sitemap');
});

test('sitemap image entries belong to their page and exist on disk', () => {
  for (const entry of entries) {
    const url = /<loc>([^<]+)<\/loc>/.exec(entry)[1];
    const page = new URL(url).pathname.slice(1) || 'index';
    const html = read(page + '.html');
    const images = Array.from(entry.matchAll(/<image:loc>([^<]+)<\/image:loc>/g), m => m[1]);
    assert.equal(new Set(images).size, images.length, url + ' has no duplicate images');
    const sources = Array.from(html.matchAll(/<(?:img|source)\b[^>]*\b(?:src|srcset)="([^"]+)"/g), m => m[1]);
    for (const image of images) {
      const relative = new URL(image).pathname.slice(1);
      assert.ok(fs.existsSync(path.join(root, relative)), image);
      assert.ok(sources.some(source => source.split(',').some(candidate => candidate.trim().split(/\s+/)[0] === relative)), image + ' must appear on ' + url);
    }
  }
});

test('business structured data uses a recognised LocalBusiness type', () => {
  const schemas = Array.from(read('index.html').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), m => JSON.parse(m[1]));
  const business = schemas.find(s => s['@id'] === base + '#business');
  assert.ok(business);
  assert.ok(['LocalBusiness', 'HomeAndConstructionBusiness', 'GeneralContractor'].includes(business['@type']), 'unrecognised business type: ' + business['@type']);
  assert.equal(business.url, base);
  assert.ok(business.name && business.telephone);
});
