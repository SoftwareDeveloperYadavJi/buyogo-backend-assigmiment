const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');

describe('Backend API Tests', () => {
    beforeEach(async () => {
        // Clear DB table
        await pool.query('DELETE FROM events');
    });

    test('1. Ingest Valid Batch', async () => {
        const events = [
            { eventId: 'E-1', eventTime: new Date().toISOString(), machineId: 'M-1', durationMs: 100, defectCount: 0 }
        ];
        const res = await request(app).post('/events/batch').send(events);
        expect(res.status).toBe(200);
        expect(res.body.accepted).toBe(1);
    });

    test('2. Dedupes Identical Payload', async () => {
        const event = { eventId: 'E-DUPE', eventTime: new Date().toISOString(), machineId: 'M-1', durationMs: 100, defectCount: 0 };

        // First ingest
        await request(app).post('/events/batch').send([event]);

        // Second ingest (identical)
        const res = await request(app).post('/events/batch').send([event]);
        expect(res.body.deduped).toBe(1);
        expect(res.body.accepted).toBe(0);
        // DB check via separate validation if needed, but response check relies on Service logic return
    });

    test('3. Updates Different Payload', async () => {
        const event1 = { eventId: 'E-UPD', eventTime: new Date().toISOString(), machineId: 'M-1', durationMs: 100, defectCount: 0 };
        const event2 = { eventId: 'E-UPD', eventTime: new Date().toISOString(), machineId: 'M-1', durationMs: 200, defectCount: 5 }; // Changed duration/defect

        await request(app).post('/events/batch').send([event1]);
        const res = await request(app).post('/events/batch').send([event2]);

        expect(res.body.updated).toBe(1);
        // Verify update via DB query
        const dbRes = await pool.query('SELECT defect_count FROM events WHERE event_id = $1', ['E-UPD']);
        expect(dbRes.rows[0].defect_count).toBe(5);
    });

    test('4. Rejects Invalid Duration', async () => {
        const events = [
            { eventId: 'E-INV-DUR', eventTime: new Date().toISOString(), machineId: 'M-1', durationMs: -1, defectCount: 0 },
            { eventId: 'E-INV-DUR-2', eventTime: new Date().toISOString(), machineId: 'M-1', durationMs: 22000000, defectCount: 0 } // > 6h
        ];
        const res = await request(app).post('/events/batch').send(events);
        expect(res.body.rejected).toBe(2);
        expect(res.body.rejections[0].reason).toBe('INVALID_DURATION');
    });

    test('5. Rejects Future Time', async () => {
        const futureTime = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // +30 mins
        const event = { eventId: 'E-FUT', eventTime: futureTime, machineId: 'M-1', durationMs: 100, defectCount: 0 };

        const res = await request(app).post('/events/batch').send([event]);
        expect(res.body.rejected).toBe(1);
        expect(res.body.rejections[0].reason).toBe('FUTURE_EVENT_TIME');
    });

    test('6. DefectCount -1 Ignored in Stats', async () => {
        const start = new Date();
        const event1 = { eventId: 'E-OK', eventTime: start.toISOString(), machineId: 'M-STATS', durationMs: 100, defectCount: 5 };
        const event2 = { eventId: 'E-UNK', eventTime: start.toISOString(), machineId: 'M-STATS', durationMs: 100, defectCount: -1 };

        await request(app).post('/events/batch').send([event1, event2]);

        const end = new Date(start.getTime() + 1000 * 60 * 60); // +1 hour
        const res = await request(app).get(`/stats?machineId=M-STATS&start=${start.toISOString()}&end=${end.toISOString()}`);

        expect(res.body.eventsCount).toBe(2);
        expect(res.body.defectsCount).toBe(5); // Only 5 from event1, event2 ignored
    });

    test('7. Stats Time Window Correctness', async () => {
        const t0 = new Date('2025-01-01T10:00:00Z');
        const t1 = new Date('2025-01-01T11:00:00Z');
        const t2 = new Date('2025-01-01T12:00:00Z');

        const events = [
            { eventId: 'E-T0', eventTime: t0.toISOString(), machineId: 'M-WIN', durationMs: 0, defectCount: 0 },
            { eventId: 'E-T1', eventTime: t1.toISOString(), machineId: 'M-WIN', durationMs: 0, defectCount: 0 },
            { eventId: 'E-T2', eventTime: t2.toISOString(), machineId: 'M-WIN', durationMs: 0, defectCount: 0 }
        ];

        await request(app).post('/events/batch').send(events);

        // Query [T0, T2) -> Should include T0, T1, exclude T2
        const res = await request(app).get(`/stats?machineId=M-WIN&start=${t0.toISOString()}&end=${t2.toISOString()}`);
        expect(res.body.eventsCount).toBe(2);
    });

    test('8. Thread Safety / Concurrency', async () => {
        // Simulate 20 concurrent batches of 50 events each for same ID => massive updates
        // Or mostly unique IDs to test Map contention? 
        // JS Map is sync, so no corruption expected, but ensure logic holds.
        // Let's test "Multiple updates to same ID" race? 
        // In Node, requests are handled sequentially in event loop, so no race on single object property access.
        // However, let's verify logical correctness under load.

        const BATCHES = 20;
        const EVENTS_PER_BATCH = 50;
        const promises = [];

        for (let i = 0; i < BATCHES; i++) {
            const batch = [];
            for (let j = 0; j < EVENTS_PER_BATCH; j++) {
                batch.push({
                    eventId: `C-${i}-${j}`,
                    eventTime: new Date().toISOString(),
                    machineId: 'M-CONC',
                    durationMs: 100,
                    defectCount: 0
                });
            }
            promises.push(request(app).post('/events/batch').send(batch));
        }

        const results = await Promise.all(promises);
        results.forEach(r => expect(r.status).toBe(200));

        const countRes = await pool.query('SELECT COUNT(*) FROM events');
        expect(parseInt(countRes.rows[0].count)).toBeGreaterThanOrEqual(BATCHES * EVENTS_PER_BATCH);
        // (Assuming unique IDs generated above. If I reused IDs, size would be smaller)
    });

    test('9. Top Defect Lines', async () => {
        const events = [
            { eventId: 'L1-1', eventTime: new Date().toISOString(), machineId: 'M-1', lineId: 'L1', defectCount: 10, durationMs: 0 },
            { eventId: 'L1-2', eventTime: new Date().toISOString(), machineId: 'M-1', lineId: 'L1', defectCount: 5, durationMs: 0 },
            { eventId: 'L2-1', eventTime: new Date().toISOString(), machineId: 'M-2', lineId: 'L2', defectCount: 2, durationMs: 0 },
        ];
        await request(app).post('/events/batch').send(events);

        const start = new Date(Date.now() - 10000).toISOString();
        const end = new Date(Date.now() + 10000).toISOString();

        const res = await request(app).get(`/stats/top-defect-lines?from=${start}&to=${end}&limit=5`);

        expect(res.body.length).toBe(2);
        expect(res.body[0].lineId).toBe('L1');
        expect(res.body[0].totalDefects).toBe(15);
        expect(res.body[1].lineId).toBe('L2');
    });
    afterAll(async () => {
        await pool.end();
    });
});
