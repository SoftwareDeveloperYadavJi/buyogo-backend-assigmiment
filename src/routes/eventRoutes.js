const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');

router.post('/batch', eventController.ingestBatch);
router.get('/stats', eventController.getStats); // Actually, usually stats is separate, but spec says GET /stats
// Wait, spec: /stats and /stats/top-defect-lines.
// If I mount this router at /events, then /events/batch is correct.
// But /stats is root-level in spec.
// Let's keep routes separate or mount carefully in app.js.

// Actually, I'll define singular routes here and mount them properly in app.js
// OR I can use specific paths here.

router.post('/events/batch', eventController.ingestBatch);
router.get('/stats', eventController.getStats);
router.get('/stats/top-defect-lines', eventController.getTopDefectLines);

module.exports = router;
