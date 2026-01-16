const MAX_DURATION_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_FUTURE_TIME_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Validates a single event.
 * @param {Object} event
 * @returns {string|null} Error reason or null if valid.
 */
function validateEvent(event) {
    if (!event.eventId) return 'MISSING_EVENT_ID';
    if (!event.eventTime) return 'MISSING_EVENT_TIME';

    // Validate Duration: 0 <= durationMs <= 6 hours
    if (typeof event.durationMs !== 'number' || event.durationMs < 0 || event.durationMs > MAX_DURATION_MS) {
        return 'INVALID_DURATION';
    }

    // Validate Future Time: eventTime <= current time + 15 mins
    // Using current time as per "Rules / assumptions"
    const eventTime = new Date(event.eventTime).getTime();
    if (isNaN(eventTime)) return 'INVALID_EVENT_TIME_FORMAT';

    const currentTime = Date.now();
    if (eventTime > currentTime + MAX_FUTURE_TIME_MS) {
        return 'FUTURE_EVENT_TIME';
    }

    return null;
}

module.exports = {
    validateEvent,
    MAX_DURATION_MS,
    MAX_FUTURE_TIME_MS
};
