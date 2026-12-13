// Each dictation upload is held in memory (up to 5 MB, plus a copy for Groq). Refuse extra
// uploads *before* express.raw reads their bodies, so a burst cannot exhaust a small instance.
const MAX_ACTIVE = 3;
const createGate = message => {
    let active = 0;
    return function uploadGate(req, res, next) {
        if (active >= MAX_ACTIVE) {
            res.set('Retry-After', '10');
            return res.status(503).json({ success: false, error: { message, code: 'AI_TEMPORARILY_UNAVAILABLE' } });
        }
        active++;
        res.once('close', () => { active--; });
        next();
    };
};

module.exports = createGate('Dictation is busy. Please try again in a few seconds.');
module.exports.create = createGate;
