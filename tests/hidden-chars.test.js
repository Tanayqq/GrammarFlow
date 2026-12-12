const { test } = require('node:test');
const assert = require('node:assert/strict');
const prompts = require('../src/config/prompts');
const { stripHiddenChars } = require('../src/utils/hiddenChars');

test('removes zero-width, bidi override, BOM, soft hyphen and tag characters', () => {
    const dirty = 'He​llo﻿ wor­ld‮!⁠' + String.fromCodePoint(0xE0041, 0xE007F);
    assert.equal(stripHiddenChars(dirty), 'Hello world!');
});

test('turns exotic spaces into normal spaces', () => {
    assert.equal(stripHiddenChars('a b c d　e'), 'a b c d e');
});

test('keeps joiners, emoji selectors and Indic text intact', () => {
    const keep = 'క్ష‍త్ర ‌क्ष 👨‍👩‍👧 ❤️';
    assert.equal(stripHiddenChars(keep), keep);
});

test('passes non-strings through', () => {
    assert.equal(stripHiddenChars(undefined), undefined);
    assert.equal(stripHiddenChars(''), '');
});

test('humanize prompts carry the AI-tell rules and plain mode does not', () => {
    const doc = prompts.getDocumentProcessingPrompt('Summarize', 'English', 'Casual', 'Friendly', true);
    const rw = prompts.getRewritePrompt('Casual', 'Friendly', 'English', true, false, '');
    for (const p of [doc, rw]) {
        assert.match(p, /NOT X BUT Y/);
        assert.match(p, /ONE-LINE CLOSERS/);
    }
    assert.doesNotMatch(prompts.getDocumentProcessingPrompt('Summarize', 'English', 'Casual', 'Friendly', false), /NOT X BUT Y/);
});
