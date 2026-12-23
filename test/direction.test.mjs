import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, '..', 'client.js'), 'utf8');

// Extract the real RTL_TEXT regex literal from client.js so tests verify shipped code
const regexMatch = src.match(/const RTL_TEXT = (\/[^\n]+\/);/);
assert.ok(regexMatch, 'RTL_TEXT regex must exist in client.js');
const RTL_TEXT = eval(regexMatch[1]);

function hasRtl(text) {
  return typeof text === 'string' && text.length > 0 && RTL_TEXT.test(text);
}

test('detects Arabic, Syriac, Hebrew, and presentation-form ranges', () => {
  assert.equal(hasRtl('فاتورة ضريبية'), true);
  assert.equal(hasRtl('السلام عليكم 123 USD'), true);
  assert.equal(hasRtl('שלום'), true); // Hebrew
  assert.equal(hasRtl('ܫܠܡܐ'), true); // Syriac
  assert.equal(hasRtl('ﻻ'), true); // presentation form U+FEEB / FE80 range
});

test('ignores Latin text, digits, emoji, and empty strings', () => {
  assert.equal(hasRtl('Hello world 123'), false);
  assert.equal(hasRtl('const x = 42;'), false);
  assert.equal(hasRtl('🚀'), false);
  assert.equal(hasRtl(''), false);
  assert.equal(hasRtl(null), false);
  assert.equal(hasRtl(undefined), false);
});

test('client code skips code elements and layout containers and uses dir=auto', () => {
  assert.ok(src.includes("pre, code, kbd, samp"));
  assert.ok(src.includes("'dir', 'auto'") || src.includes('el.setAttribute(\'dir\', \'auto\')'));
  assert.ok(src.includes('LAYOUT_DISPLAY'));
  assert.ok(src.includes('MutationObserver'));
  assert.ok(src.includes('requestAnimationFrame'));
});
