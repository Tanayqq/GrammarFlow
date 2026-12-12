// Removes invisible junk from text: zero-width marks, bidi overrides, tag characters, odd spaces.
// Idea from guillaumemeyer/watermarks-remover (MIT); only the deterministic character layer is used.
// Kept on purpose: U+200C/U+200D (Hindi, Telugu, Kannada conjuncts and emoji sequences), U+FE0F (emoji style),
// LRM/RLM (right-to-left text), Mongolian variation selectors U+180B-180D (they pick a real letter form)
// and flag tag sequences such as England and Scotland.

const HIDDEN = '[\\u00AD\\u034F\\u061C\\u115F\\u1160\\u17B4\\u17B5\\u180E\\u200B\\u2060-\\u2064\\u206A-\\u206F\\u3164\\uFEFF\\uFFA0\\u202A-\\u202E\\u2066-\\u2069]|\\uDB40[\\uDC00-\\uDC7F]';
const FLAG_OR_HIDDEN = new RegExp(`(\\uD83C\\uDFF4(?:\\uDB40[\\uDC20-\\uDC7E])+\\uDB40\\uDC7F)|${HIDDEN}`, 'g');
const ODD_SPACES = /[   -   　]/g;

const stripHiddenChars = (text) => (typeof text === 'string'
    ? text.replace(FLAG_OR_HIDDEN, (match, flag) => flag || '').replace(ODD_SPACES, ' ')
    : text);

module.exports = { stripHiddenChars };
