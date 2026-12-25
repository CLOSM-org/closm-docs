import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// CloudFront Functions has no module system, so the file is loaded as a plain script
const context = {};
vm.runInNewContext(readFileSync(new URL('./url-rewrite.js', import.meta.url), 'utf8'), context);

const run = (uri, querystring = {}) =>
  context.handler({
    request: { uri, querystring, headers: { host: { value: 'docs.closm.llc' } } },
  });

for (const [uri, expected] of [
  ['/', '/'],
  ['/i/intro/', '/i/intro/index.html'],
  ['/v1.0/', '/v1.0/index.html'],
  ['/style.css', '/style.css'],
  ['/_astro/font.C0ZWG0i6.woff2', '/_astro/font.C0ZWG0i6.woff2'],
  ['/pagefind/pagefind.en_776c39cfc7.pf_meta', '/pagefind/pagefind.en_776c39cfc7.pf_meta'],
]) {
  test(`${uri} is served from ${expected}`, () => assert.equal(run(uri).uri, expected));
}

for (const [uri, querystring, expected] of [
  ['/i/intro', {}, 'https://docs.closm.llc/i/intro/'],
  ['/v1.0', {}, 'https://docs.closm.llc/v1.0/'],
  ['/i/intro', { a: { value: '1' }, q: { value: '%E3%81%82%26' } }, 'https://docs.closm.llc/i/intro/?a=1&q=%E3%81%82%26'],
  ['/i', { a: { value: '1', multiValue: [{ value: '1' }, { value: '2' }] }, b: { value: '' } }, 'https://docs.closm.llc/i/?a=1&a=2&b='],
  ['//example.com/a', {}, 'https://docs.closm.llc//example.com/a/'],
]) {
  test(`${uri} redirects to ${expected}`, () => {
    const response = run(uri, querystring);
    assert.equal(response.statusCode, 301);
    assert.equal(response.headers.location.value, expected);
  });
}
