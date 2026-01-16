const { pool } = require('../config/db');
const { validateEvent } = require('../utils/utils');
const crypto = require('crypto');

// Helper to hash payload for dedupe check
function hashPayload(event) {
    const copy = { ...event };
    delete copy.receivedTime; // Ignore receivedTime
    // Sort keys to ensure consistent hash
    return crypto.createHash('md5').update(JSON.stringify(copy, Object.keys(copy).sort())).digest('hex');
}

class EventService {
    async ingestBatch(events) {
        const result = {
            accepted: 0,
            deduped: 0,
            updated: 0,
            rejected: 0,
            rejections: []
        };

        const now = new Date().toISOString();
        const validEvents = [];

        // 1. Validate All (Sync)
        for (const rawEvent of events) {
            const failureReason = validateEvent(rawEvent);
            if (failureReason) {
                result.rejected++;
                result.rejections.push({ eventId: rawEvent.eventId, reason: failureReason });
            } else {
                validEvents.push(rawEvent);
            }
        }

        // 2. Process Valid Events in Parallel
        // Using Promise.all allows concurrent execution. 
        // Postgres pool will queue if > pool size.
        await Promise.all(validEvents.map(async (rawEvent) => {
            const payloadHash = hashPayload(rawEvent);
            const lineId = rawEvent.lineId || null;

            try {
                // Try Insert (INSERT ... DO NOTHING)
                const insertRes = await pool.query(`
                INSERT INTO events (event_id, machine_id, event_time, received_time, duration_ms, defect_count, line_id, payload_hash)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                ON CONFLICT (event_id) DO NOTHING
            `, [
                    rawEvent.eventId,
                    rawEvent.machineId,
                    rawEvent.eventTime,
                    now,
                    rawEvent.durationMs,
                    rawEvent.defectCount,
                    lineId,
                    payloadHash
                ]);

                if (insertRes.rowCount > 0) {
                    // Successfully inserted
                    result.accepted++;
                } else {
                    // Row exists. Try Update if hash differs.
                    // We update only if payload_hash is different.
                    const updateRes = await pool.query(`
                    UPDATE events SET 
                        machine_id = $1, event_time = $2, received_time = $3, duration_ms = $4, defect_count = $5, line_id = $6, payload_hash = $7
                    WHERE event_id = $8 AND payload_hash != $7
                `, [
                        rawEvent.machineId,
                        rawEvent.eventTime,
                        now,
                        rawEvent.durationMs,
                        rawEvent.defectCount,
                        lineId,
                        payloadHash,
                        rawEvent.eventId
                    ]);

                    if (updateRes.rowCount > 0) {
                        result.updated++;
                    } else {
                        // Exists AND hash matches (or race condition where it was deleted, but assuming no deletes)
                        result.deduped++;
                    }
                }
            } catch (err) {
                console.error(`Error processing event ${rawEvent.eventId}:`, err);
                // We count as rejected effectively, but usually this is a server error.
                // Requirement asks for atomic counts. If DB fails, we can't count it as accepted.
                // We'll log it.
            }
        }));

        return result;
    }

    async getStats(machineId, start, end) {
        // Postgres query
        const query = `
        SELECT 
            COUNT(*) as events_count,
            SUM(CASE WHEN defect_count != -1 THEN defect_count ELSE 0 END) as defects_count
        FROM events
        WHERE machine_id = $1 AND event_time >= $2 AND event_time < $3
      `;

        const res = await pool.query(query, [machineId, start, end]);
        const row = res.rows[0];

        const eventsCount = parseInt(row.events_count, 10);
        const defectsCount = parseInt(row.defects_count, 10) || 0;

        // Calc duration
        const startDate = new Date(start);
        const endDate = new Date(end);
        const windowHours = (endDate - startDate) / 1000 / 3600;

        // Handle division by zero
        const avgDefectRate = windowHours > 0 ? (defectsCount / windowHours) : 0;
        const status = (avgDefectRate < 2.0) ? 'Healthy' : 'Warning';

        return {
            machineId,
            start,
            end,
            eventsCount,
            defectsCount,
            avgDefectRate: Number(avgDefectRate.toFixed(2)),
            status
        };
    }

    async getTopDefectLines(factoryId, from, to, limit) {
        const query = `
        SELECT 
            line_id,
            SUM(CASE WHEN defect_count != -1 THEN defect_count ELSE 0 END) as total_defects,
            COUNT(*) as event_count
        FROM events
        WHERE event_time >= $1 AND event_time < $2
          AND line_id IS NOT NULL
        GROUP BY line_id
        ORDER BY total_defects DESC
        LIMIT $3
      `;

        const res = await pool.query(query, [from, to, limit]);

        return res.rows.map(row => {
            const totalDefects = parseInt(row.total_defects, 10);
            const eventCount = parseInt(row.event_count, 10);
            const defectsPercent = eventCount > 0 ? (totalDefects / eventCount) * 100 : 0;

            return {
                lineId: row.line_id,
                totalDefects,
                eventCount,
                defectsPercent: Number(defectsPercent.toFixed(2))
            };
        });
    }
}

module.exports = new EventService();
