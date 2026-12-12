const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-module');
const { scrubAiTells, polishHumanized, polishWithOptions } = require('../src/utils/aiTells');

test('drops stock closers that stand as their own sentence', () => {
    assert.equal(scrubAiTells('Trust matters. Let that sink in.'), 'Trust matters.');
    assert.equal(scrubAiTells('Trust matters. Let that sink in. Next point stays.'), 'Trust matters. Next point stays.');
    assert.equal(scrubAiTells('Fine. That is the real win.\n\nNew paragraph.'), 'Fine.\n\nNew paragraph.');
    assert.equal(scrubAiTells('Para one. Read that again.\n\nPara two.'), 'Para one.\n\nPara two.');
});

test('keeps the same words when they are part of a normal sentence', () => {
    const keep = 'I said, let that sink in, then left. They want you to think about that decision.';
    assert.equal(scrubAiTells(keep), keep);
    assert.equal(scrubAiTells('Think about that decision before signing.'), 'Think about that decision before signing.');
    assert.equal(scrubAiTells('Please think about that, then decide.'), 'Please think about that, then decide.');
});

test('removes two stock closers in a row, and never returns an empty answer', () => {
    assert.equal(scrubAiTells('Fine. Read that again. Let that sink in.'), 'Fine.');
    assert.equal(scrubAiTells('Let that sink in.'), 'Let that sink in.');
});

test('Turnitout path follows enable_ai_tell_scrubber and protected_terms', async () => {
    const run = async extra => {
        const fakeFetch = async () => ({ ok: true, json: async () => ({ success: true, humanized_text: 'Trust matters.​ Let that sink in.' }) });
        const module = load('src/controllers/ai.controller.js', {
            '../services/ai.service': {}, '../queue': {}, '../historyQueue': {}, '../historyWorker': {}, '../db': {}
        }, { fetch: fakeFetch, AbortSignal });
        const saved = { url: process.env.TURNITOUT_API_URL, key: process.env.TURNITOUT_API_KEY };
        process.env.TURNITOUT_API_URL = 'http://turnitout.test'; process.env.TURNITOUT_API_KEY = 'k';
        let body;
        try {
            await module.humanizeText({ body: { text: 'Some draft text here.', ...extra }, headers: {} },
                { status() { return this; }, json(b) { body = b; return this; } });
        } finally {
            if (saved.url === undefined) delete process.env.TURNITOUT_API_URL; else process.env.TURNITOUT_API_URL = saved.url;
            if (saved.key === undefined) delete process.env.TURNITOUT_API_KEY; else process.env.TURNITOUT_API_KEY = saved.key;
        }
        return body.humanized_text;
    };
    assert.equal(await run({}), 'Trust matters.');
    assert.equal(await run({ enable_ai_tell_scrubber: false }), 'Trust matters. Let that sink in.');
    assert.equal(await run({ protected_terms: ['Let that sink in'] }), 'Trust matters. Let that sink in.');
});

test('turns em dashes into commas but leaves number ranges and line starts alone', () => {
    assert.equal(scrubAiTells('A tool—a good one.'), 'A tool, a good one.');
    assert.equal(scrubAiTells('Done.— really'), 'Done. really');
    assert.equal(scrubAiTells('Years 2020–2024 and 10 – 20 stay.'), 'Years 2020–2024 and 10 – 20 stay.');
    assert.equal(scrubAiTells('- item\n— quote at line start'), '- item\n— quote at line start');
});

test('polish removes hidden characters and stock phrases together; non-strings pass through', () => {
    assert.equal(polishHumanized('He​llo there. Let that sink in.'), 'Hello there.');
    assert.equal(polishHumanized(undefined), undefined);
});

test('the Humanize AI text endpoint applies the stock-phrase clean-up', async () => {
    const module = load('src/controllers/ai.controller.js', {
        '../services/ai.service': { callGroqAPI: async () => ({ text: 'It is a new way—truly. Let that sink in.', source: 'test' }) },
        '../queue': {}, '../historyQueue': {}, '../historyWorker': {}, '../db': {}
    });
    const saved = { url: process.env.TURNITOUT_API_URL, key: process.env.TURNITOUT_API_KEY };
    delete process.env.TURNITOUT_API_URL; delete process.env.TURNITOUT_API_KEY;
    let body;
    try {
        await module.humanizeText({ body: { text: 'Some draft text here.' }, headers: {} },
            { status() { return this; }, json(b) { body = b; return this; } });
    } finally {
        if (saved.url !== undefined) process.env.TURNITOUT_API_URL = saved.url;
        if (saved.key !== undefined) process.env.TURNITOUT_API_KEY = saved.key;
    }
    assert.equal(body.humanized_text, 'It is a new way, truly.');
});

test('a line break alone does not end a sentence', () => {
    assert.equal(scrubAiTells('Read that again\nbefore signing.'), 'Read that again\nbefore signing.');
});

test('the stock-phrase pass respects the off switch and overlapping protected terms', () => {
    const t = 'Trust matters. Let that sink in.\u200B';
    assert.equal(polishWithOptions(t), 'Trust matters.');
    assert.equal(polishWithOptions(t, { scrub: false }), 'Trust matters. Let that sink in.');
    assert.equal(polishWithOptions(t, { protectedTerms: ['sink in'] }), 'Trust matters. Let that sink in.');
    assert.equal(polishWithOptions('Trust matters. Read that again.', { protectedTerms: ['Read that'] }), 'Trust matters. Read that again.');
    assert.equal(polishWithOptions(t, { protectedTerms: ['Trust'] }), 'Trust matters.');
});

test('cuts stock lead-ins and capitalises what follows, only at sentence start', () => {
    assert.equal(scrubAiTells('Trust matters. Here\u2019s the thing: some say it works.'), 'Trust matters. Some say it works.');
    assert.equal(scrubAiTells("Here's the thing, we shipped."), 'We shipped.');
    assert.equal(scrubAiTells('He said here\'s the thing: nothing.'), 'He said here\'s the thing: nothing.');
});

test('the Humanize prompt keeps point order and number style', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'controllers', 'ai.controller.js'), 'utf8');
    assert.match(src, /KEEP THE ORDER OF THE POINTS/);
    assert.match(src, /if it says 12, write 12/);
    assert.doesNotMatch(src, /REORDER POINTS/);
});

test('protected lead-ins and protected words after a lead-in are left as written', () => {
    assert.equal(polishWithOptions("Here's the thing, we shipped.", { protectedTerms: ["Here's the thing"] }), "Here's the thing, we shipped.");
    assert.equal(polishWithOptions('Here\u2019s the thing: npm works.', { protectedTerms: ['npm'] }), 'npm works.');
    assert.equal(polishWithOptions("Here's the thing: it works.", { protectedTerms: ['npm'] }), 'It works.');
});
