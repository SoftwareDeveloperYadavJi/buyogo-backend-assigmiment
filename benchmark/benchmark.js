const axios = require('axios');
const app = require('../src/app');
const http = require('http');

const PORT = 3001;
const URL = `http://localhost:${PORT}/events/batch`;

async function runBenchmark() {
    // Start server
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(PORT, resolve));
    console.log(`Benchmark server running on port ${PORT}`);

    // Generate 1000 events
    const events = [];
    const now = new Date().toISOString();
    for (let i = 0; i < 1000; i++) {
        events.push({
            eventId: `E-${i}`,
            eventTime: now,
            machineId: `M-${i % 10}`,
            durationMs: 1000 + (i % 500),
            defectCount: i % 100 === 0 ? 1 : 0
        });
    }

    // Measure time
    const start = process.hrtime();

    try {
        const res = await axios.post(URL, events);
        const end = process.hrtime(start);
        const timeMs = (end[0] * 1000 + end[1] / 1e6).toFixed(2);

        console.log(`Batch size: ${events.length}`);
        console.log(`Status: ${res.status}`);
        console.log(`Time taken: ${timeMs} ms`);
        console.log(`Response:`, res.data);

        if (timeMs > 1000) {
            console.error('FAIL: Time exceeded 1000ms');
        } else {
            console.log('PASS: Performance requirement met');
        }

    } catch (err) {
        console.error('Benchmark failed:', err.message);
    } finally {
        server.close();
    }
}

runBenchmark();
