// Removes invisible junk from text: zero-width marks, bidi overrides, tag characters, odd spaces.
// Idea from guillaumemeyer/watermarks-remover (MIT); only the deterministic character layer is used.
// Kept on purpose: U+200C/U+200D (needed by Hindi, Telugu, Kannada conjuncts and emoji sequences),
// U+FE0F (emoji style) and LRM/RLM (needed by right-to-left text).

const INVISIBLE = /[­͏؜ᅟᅠ឴឵᠋-᠎​⁠-⁤⁪-⁯ㅤ﻿ﾠ‪-‮⁦-⁩]|\uDB40[\uDC00-\uDC7F]/g;
// shortcut: tag characters are removed even inside flag emoji subdivisions (rare), revisit if users report it.
const ODD_SPACES = /[   -   　]/g;

const stripHiddenChars = (text) => (typeof text === 'string'
    ? text.replace(INVISIBLE, '').replace(ODD_SPACES, ' ')
    : text);

module.exports = { stripHiddenChars };
