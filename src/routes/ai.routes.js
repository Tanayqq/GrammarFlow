const express = require('express');
const router = express.Router();
const aiController = require('../controllers/ai.controller');
const { aiLimiter, docLimiter, readLimiter, executionLimiter, dictationLimiter, feedbackLimiter, scanLimiter } = require('../middlewares/rateLimiter');
const { submitFeedback } = require('../controllers/feedback.controller');
const { passiveAuth } = require('../middlewares/auth');
const authRoutes = require('./auth.routes');
const validateAIInput = require('../middlewares/validateAIInput');
const clientConcurrency = require('../middlewares/clientConcurrency');

router.use('/auth', authRoutes);
router.post('/feedback', feedbackLimiter, submitFeedback);

router.post('/dev-editor/execute', passiveAuth, executionLimiter, async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const execution=require('../services/execution.service');
    try{execution.validate(req.body);}catch{return res.status(400).json({success:false,error:{message:'Use a supported language, up to 1,000 lines / 60,000 characters and 50 short input lines.'}});}
    const controller=new AbortController();
    const closed=()=>{if(!res.writableEnded)controller.abort();};res.once('close',closed);
    try{const result=await execution.execute(req.body,{signal:controller.signal});if(!res.destroyed)res.status(result.status).json(result.body);}
    finally{res.removeListener('close',closed);}
});

router.post('/dev-editor/assist', passiveAuth, aiLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const assistant = require('../../dev-editor-demo/assistant.cjs');
    try {
        assistant.requestFor(req.body);
    } catch {
        return res.status(400).json({success:false,error:{message:'Choose a supported language and use up to 1,000 lines / 60,000 characters, with at most 1,000 characters per line.'}});
    }
    const result = await assistant.assist(req.body, {localAdmission:false});
    return res.status(result.status).json(result.body);
});

// All AI operation routes include passiveAuth so req.userId is set when user is logged in.
// This ensures history is saved under the user's account, not just guest_session_id.
router.post('/rewrite',          passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.rewrite);
router.post('/transcribe',       passiveAuth, dictationLimiter, aiController.transcribe);           // Voice dictation (Groq Whisper)
router.post('/grammar-fix',      passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.grammarFix);
router.post('/suggestions',      passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.suggestions);
router.post('/autocomplete',     passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.autocomplete);
router.post('/analyze-realtime', passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.analyzeRealtime);       // Phase 3 (sentence-level)
router.post('/analyze-smart',    passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.analyzeSmartSuggestions);  // Phase 4 (paragraph-level)
router.post('/process-document', passiveAuth, validateAIInput, docLimiter, clientConcurrency, aiController.processDocument);       // Phase 6 (Document/Image)
router.post('/scan',             passiveAuth, scanLimiter, require('../controllers/scan.controller').scan);   // Optional OXR scan
router.post('/humanize',         passiveAuth, validateAIInput, aiLimiter, clientConcurrency, aiController.humanizeText);          // AI Humanizer (Turnitout-Humanizer)

router.get('/job/:jobId',    passiveAuth, readLimiter, aiController.checkJobStatus);   // Poll job status (GET)
router.post('/job/:jobId',   passiveAuth, readLimiter, aiController.checkJobStatus);   // Poll job status (POST - extension support)
router.get('/history',       passiveAuth, readLimiter, aiController.getHistory);        // History (auth-aware)
router.get('/history/:id',   passiveAuth, readLimiter, aiController.getHistoryDetail); // Detail (auth-aware)
router.delete('/history',     passiveAuth, readLimiter, aiController.deleteAllHistory); // Clear all (auth-aware)
router.delete('/history/:id', passiveAuth, readLimiter, aiController.deleteHistory);   // Delete (auth-aware)

module.exports = router;
