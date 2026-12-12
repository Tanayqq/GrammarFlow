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

test('keeps Mongolian variation selectors and the England and Scotland flags', () => {
    const mongolian = 'ᠭ᠋ᠠᠯ';
    const england = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';
    const scotland = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    assert.equal(stripHiddenChars(mongolian), mongolian);
    assert.equal(stripHiddenChars(england), england);
    assert.equal(stripHiddenChars(scotland), scotland);
    assert.notEqual(stripHiddenChars(england), stripHiddenChars(scotland));
    assert.equal(stripHiddenChars('a\u{E0041}b' + england), 'ab' + england);
});

test('queued grammar fix result is cleaned only when humanize was on', async () => {
    const load = require('./load-module');
    const job = humanize => ({
        data: { guest_session_id: 'guest-test-id-0001', humanize },
        getState: async () => 'completed',
        returnvalue: { text: 'He​llo', source: 'test' }
    });
    const check = async humanize => {
        const module = load('src/controllers/ai.controller.js', {
            '../services/ai.service': {}, '../historyQueue': {}, '../historyWorker': {}, '../db': {},
            '../queue': { aiQueue: { getJob: async () => job(humanize) }, redisConnection: {} }
        });
        let body;
        await module.checkJobStatus({ params: { jobId: '1' }, headers: { 'x-guest-session-id': 'guest-test-id-0001' } },
            { status() { return this; }, json(b) { body = b; return this; } });
        return body;
    };
    assert.equal((await check(true)).data.result, 'Hello');
    assert.equal((await check(false)).data.result, 'He​llo');
});

test('the Humanize AI text tool cleans hidden characters and sends the AI-tell rules to the model', async () => {
    const load = require('./load-module');
    let sentPrompt, sentOptions;
    const module = load('src/controllers/ai.controller.js', {
        '../services/ai.service': { callGroqAPI: async (prompt, _t, _temp, options) => { sentPrompt = prompt; sentOptions = options; return { text: 'He​llo there', source: 'test' }; } },
        '../queue': {}, '../historyQueue': {}, '../historyWorker': {}, '../db': {}
    });
    let body;
    const saved = { url: process.env.TURNITOUT_API_URL, key: process.env.TURNITOUT_API_KEY };
    delete process.env.TURNITOUT_API_URL; delete process.env.TURNITOUT_API_KEY; // force the model path
    try {
        await module.humanizeText({ body: { text: 'Hello there, this is a draft.' }, headers: {} },
            { status() { return this; }, json(b) { body = b; return this; } });
    } finally {
        if (saved.url !== undefined) process.env.TURNITOUT_API_URL = saved.url;
        if (saved.key !== undefined) process.env.TURNITOUT_API_KEY = saved.key;
    }
    assert.equal(body.humanized_text, 'Hello there');
    assert.equal(sentOptions.model, 'openai/gpt-oss-120b');
    assert.match(sentPrompt, /NOT X BUT Y/);
    assert.match(sentPrompt, /ADD NOTHING THAT IS NOT IN THE SOURCE/);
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
        assert.match(p, /DON'T SPELL OUT THE LESSON/);
        assert.match(p, /NAME FEELINGS PLAINLY/);
        assert.match(p, /BE SPECIFIC/);
        assert.match(p, /Never add new facts/);
    }
    assert.doesNotMatch(prompts.getDocumentProcessingPrompt('Summarize', 'English', 'Casual', 'Friendly', false), /NOT X BUT Y/);
});
