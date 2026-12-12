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

const scrubAiTells = (text) => {
    if (typeof text !== 'string') return text;
    const cleaned = text
        .replace(STOCK_CLOSERS, '')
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
const polishHumanized = (text) => scrubAiTells(stripHiddenChars(text));

// Stock-phrase pass is skipped when the caller turned it off, or protected a term that overlaps a stock phrase or dash.
const STOCK_WORDS = ['let that sink in', 'read that again', 'think about that', 'real win'];
const polishWithOptions = (text, { scrub = true, protectedTerms = [] } = {}) => {
    const overlaps = protectedTerms.some(t => {
        const term = String(t).toLowerCase().trim();
        return term && (/[\u2013\u2014]/.test(term) || STOCK_WORDS.some(w => w.includes(term) || term.includes(w)));
    });
    return scrub && !overlaps ? polishHumanized(text) : stripHiddenChars(text);
};

module.exports = { scrubAiTells, polishHumanized, polishWithOptions };
