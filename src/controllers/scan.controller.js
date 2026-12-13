// Optional high-accuracy OCR: relays one file to SoMark OXR, which browsers cannot call directly (no CORS).
// The file is held in memory only and its contents are never logged.
const OXR_DEFAULT = 'https://free-oxr.somark.ai/api/v1';

// Declared type must match the file's first bytes.
const TYPES = {
    'application/pdf': { ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46] },
    'image/png': { ext: 'png', magic: [0x89, 0x50, 0x4E, 0x47] },
    'image/jpeg': { ext: 'jpg', magic: [0xFF, 0xD8, 0xFF] }
};

// OXR returns tables as HTML; the page and the AI need plain rows. Other "<" text is left alone.
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&amp;': '&' };
const flattenTables = text => text.replace(/<table\b[\s\S]*?<\/table>/gi, table => table
    .replace(/<\/t[dh]>\s*<t[dh]\b[^>]*>/gi, ' | ')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/?(table|thead|tbody|tr|td|th)\b[^>]*>/gi, '')
    .replace(/&(lt|gt|quot|#39|nbsp|amp);/g, entity => ENTITIES[entity]));

const scan = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const kind = TYPES[type];
    if (!kind || !Buffer.isBuffer(req.body) || !kind.magic.every((byte, i) => req.body[i] === byte)) {
        return res.status(400).json({ success: false, error: { message: 'Upload a PDF, PNG or JPG file.' } });
    }
    // A cancelled request frees its gate slot, so its upstream call must stop too.
    const gone = new AbortController();
    const stop = () => gone.abort();
    res.once('close', stop);
    try {
        const form = new FormData();
        form.append('file', new Blob([req.body], { type }), `upload.${kind.ext}`);
        form.append('api_key', process.env.OXR_API_KEY || 'dummy'); // the free API takes any value
        form.append('output_formats', 'markdown');
        const upstream = await fetch(`${process.env.OXR_API_URL || OXR_DEFAULT}/parse/sync`, {
            method: 'POST', body: form, signal: AbortSignal.any([AbortSignal.timeout(90000), gone.signal])
        });
        const body = await upstream.json();
        const text = body?.data?.result?.outputs?.markdown;
        if (!upstream.ok || body.code !== 0 || typeof text !== 'string') throw new Error(`upstream ${upstream.status} code ${body?.code}`);
        return res.json({ success: true, data: { text: flattenTables(text) } });
    } catch (error) {
        console.error('[Scan] OXR request failed:', error.message);
        return res.status(502).json({ success: false, error: { message: 'High-accuracy scan is unavailable right now.' } });
    } finally {
        res.removeListener('close', stop);
    }
};

module.exports = { scan };
