const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const load = require('./load-module');
const { EventEmitter } = require('node:events');

const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 1, 2]);
const call = async (upstream, body = PNG, type = 'image/png') => {
    let sent = 0;
    const res = fakeRes();
    const { scan } = load('src/controllers/scan.controller.js', {}, {
        FormData, Blob, AbortSignal, AbortController, console: { error() {} },
        fetch: async (url, options) => { sent++; return upstream(options, res); }
    });
    await scan({ headers: { 'content-type': type }, body }, res);
    return { res, sent };
};
const fakeRes = () => ({ code: 200, events: new EventEmitter(), setHeader() {},
    once(name, fn) { this.events.once(name, fn); }, removeListener(name, fn) { this.events.removeListener(name, fn); }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });

test('returns the recognised text', async () => {
    const { res } = await call(() => ({ ok: true, json: async () => ({ code: 0, data: { result: { outputs: { markdown: 'Total 240' } } } }) }));
    assert.equal(res.body.data.text, 'Total 240');
});

test('tables come back as plain rows, and other angle brackets are kept', async () => {
    const markdown = '<table><tr><td>Region</td><td>Q1</td></tr><tr><td>North</td><td>A &amp; B</td></tr></table>\nif a<b &amp; c';
    const { res } = await call(() => ({ ok: true, json: async () => ({ code: 0, data: { result: { outputs: { markdown } } } }) }));
    assert.equal(res.body.data.text, 'Region | Q1\nNorth | A & B\n\nif a<b &amp; c');
});

test('the page only uses the outside scan for English pages', () => {
    const app = readFileSync(path.join(__dirname, '..', 'public', 'app-v16.js'), 'utf8');
    assert.match(app, /ocrLanguageSelect'\)\.value === 'eng' && \[/);
});

test('refuses a file that is not what it claims to be, without sending it anywhere', async () => {
    for (const [body, type] of [[Buffer.from('<html>'), 'image/png'], [PNG, 'text/html'], [{}, 'application/pdf']]) {
        const { res, sent } = await call(() => { throw new Error('must not be called'); }, body, type);
        assert.equal(res.code, 400);
        assert.equal(sent, 0);
    }
});

test('an outside-service failure becomes a 502, so the page can fall back', async () => {
    for (const upstream of [() => { throw new Error('timeout'); }, () => ({ ok: true, json: async () => ({ code: 5 }) })]) {
        assert.equal((await call(upstream)).res.code, 502);
    }
});

test('the scan box is off by default, says where the file goes and credits OXR', () => {
    const html = readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    const box = html.match(/<input type="checkbox" id="oxrToggle"[^>]*>/)[0];
    assert.doesNotMatch(box, /checked/);
    assert.match(html, /sent through our server to SoMark/);
    assert.match(html, /href="https:\/\/github\.com\/SoMarkAI\/OXR"[^>]*>Powered by SoMark OXR</);
});

test('a client that goes away stops the outside call', async () => {
    let signal;
    await call((options, res) => { signal = options.signal; res.events.emit('close'); throw new Error('aborted'); });
    assert.equal(signal.aborted, true);
});
