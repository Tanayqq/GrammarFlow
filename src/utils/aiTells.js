// Deterministic last pass for Humanize output. The small model often keeps stock closers and em dashes
// even when told not to, so these exact patterns are removed in code. Only whole stock sentences are
// dropped; anything else is left to the prompt.

const { stripHiddenChars } = require('./hiddenChars');

// A stock closer is only dropped when it stands as its own sentence.
// The phrase must end its sentence with "." or "!" (a bare line break does not count); the sentence
// start is checked with a lookbehind so that two closers in a row are both found.
const STOCK_CLOSERS = /(?<=^|\n|[.!?]["')\]]?[ \t]+)(?:let that sink in|read that again|think about that|that(?:'|’)s the real win|that is the real win)[.!](?=[ \t]|\n|$)[ \t]*/gim;
// Em dash (and a spaced en dash) used as punctuation, not inside a number range such as 2020-2024.
const DASH = /[ \t]*(?:—|[ \t]–)[ \t]*/g;

// Stock lead-ins at the start of a sentence are cut and the next word is capitalised.
const LEAD_INS = /(?<=^|\n|[.!?]["')\]]?[ \t]+)(?:here(?:'|\u2019)s the thing|here(?:'|\u2019)s the kicker|let(?:'|\u2019)s be honest|the truth is)[:,][ \t]+(\p{L})/giu;

const scrubAiTells = (text, protectedTerms = []) => {
    if (typeof text !== 'string') return text;
    const cleaned = text
        .replace(STOCK_CLOSERS, '')
        .replace(LEAD_INS, (m, c, offset, whole) => {
            // Keep the case of a protected word that follows the lead-in (for example "npm").
            const word = (whole.slice(offset + m.length - c.length).match(/^[\p{L}\p{N}'\u2019-]+/u) || [''])[0];
            return protectedTerms.some(t => String(t).trim().startsWith(word)) ? c : c.toUpperCase();
        })
        .replace(/[ \t]+$/gm, '')
        .replace(DASH, (m, offset, whole) => {
            const before = whole[offset - 1];
            const after = whole[offset + m.length];
            if (before === undefined || after === undefined || before === '\n' || after === '\n') return m; // list or line edge
            if (/\d/.test(before) && /\d/.test(after)) return m; // range such as 10 - 20
            return /[.!?:;,]/.test(before) ? ' ' : ', ';
        })
        .trim();
    return cleaned || text; // never return an empty answer
};

// Hidden-character clean-up plus the stock-phrase pass; used for every Humanize result.
const polishHumanized = (text, protectedTerms = []) => scrubAiTells(stripHiddenChars(text), protectedTerms);

// Stock-phrase pass is skipped when the caller turned it off, or protected a term that overlaps a stock phrase or dash.
const STOCK_WORDS = ['let that sink in', 'read that again', 'think about that', 'real win', "here's the thing", "here's the kicker", "let's be honest", 'the truth is'];
const polishWithOptions = (text, { scrub = true, protectedTerms = [] } = {}) => {
    const overlaps = protectedTerms.some(t => {
        const term = String(t).toLowerCase().replace(/\u2019/g, "'").trim();
        return term && (/[\u2013\u2014]/.test(term) || STOCK_WORDS.some(w => w.includes(term) || term.includes(w)));
    });
    return scrub && !overlaps ? polishHumanized(text, protectedTerms) : stripHiddenChars(text);
};

module.exports = { scrubAiTells, polishHumanized, polishWithOptions };
