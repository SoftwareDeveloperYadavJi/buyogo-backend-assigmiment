const eventService = require('../services/eventService');

exports.ingestBatch = async (req, res) => {
    try {
        const events = req.body;
        if (!Array.isArray(events)) {
            return res.status(400).json({ error: 'Input must be a JSON array of events' });
        }
        const result = await eventService.ingestBatch(events);
        res.status(200).json(result);
    } catch (error) {
        console.error('Ingest Error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

exports.getStats = async (req, res) => {
    try {
        const { machineId, start, end } = req.query;
        if (!machineId || !start || !end) {
            return res.status(400).json({ error: 'Missing required query params: machineId, start, end' });
        }
        const stats = await eventService.getStats(machineId, start, end);
        res.status(200).json(stats);
    } catch (error) {
        console.error('Stats Error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

exports.getTopDefectLines = async (req, res) => {
    try {
        const { factoryId, from, to, limit } = req.query;
        if (!from || !to) {
            return res.status(400).json({ error: 'Missing required query params: from, to' });
        }

        const limitNum = limit ? parseInt(limit, 10) : 10;

        const results = await eventService.getTopDefectLines(factoryId, from, to, limitNum);
        res.status(200).json(results);
    } catch (error) {
        console.error('TopDefects Error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};
