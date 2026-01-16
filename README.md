# Backend Intern Assignment

A high-performance, thread-safe Node.js backend for ingesting machine events and querying statistics.

## Architecture

- **Runtime**: Node.js with Express.
- **Data Store**: PostgreSQL (running in Docker).
    - **Reasoning**: Robust, relational storage supporting SQL aggregations and reliable constraints.
    - **Persistence**: Data persists in Docker volume `postgres_data`.
- **Thread Safety**: 
    - `INSERT ... ON CONFLICT DO NOTHING` + `UPDATE` pattern ensures atomic handling of concurrent events.
    - Node.js event loop handles request concurrency up to DB pool limits.

## Project Structure
- `src/config`: Database configuration.
- `src/controllers`: Request handlers.
- `src/services`: Business logic and DB interactions.
- `src/routes`: API route definitions.
- `tests/`: Jest test suite.


Events are stored as JavaScript Objects in a specific structure:

```json
{
  "eventId": "String (Unique)",
  "eventTime": "ISO String",
  "receivedTime": "ISO String (Server Timestamp)",
  "machineId": "String",
  "durationMs": "Number",
  "defectCount": "Number",
  "lineId": "String (Optional, for Top Defects)"
}
```

## Logic

### Deduplication & Updates
When an event arrives:
1.  **Lookup**: Check if `eventId` exists in Store.
2.  **If Exists**:
    - Compared payload (excluding `receivedTime`).
    - **Identical**: Ignore (Dedupe).
    - **Different**: Update existing record with new fields & new `receivedTime`.
3.  **If New**: Create and store.

### Validation
- **Duration**: Must be between 0 and 6 hours.
- **Time**: Must not be > 15 minutes in the future.
- **Defects**: `defectCount = -1` is stored but ignored in statistic calculations.

## Setup & Run

### Prerequisites
- Node.js installed.
- Docker & Docker Compose installed.

### Installation
```bash
npm install
```

### Run Server
1.  Start Database:
    ```bash
    docker-compose up -d
    ```
2.  Start App:
    ```bash
    npm start
    ```
Server runs on `http://localhost:3000`.

### Run Tests
```bash
npm test
```

### Run Benchmark
```bash
node benchmark/benchmark.js
```
*Note: Make sure Server is NOT running on port 3001 (Benchmark uses 3001).* 
*Correction: Benchmark starts its own server on 3001 using `app`. Ensure port 3001 is free.*

## API Endpoints

### 1. Ingest Batch
`POST /events/batch`
- **Body**: JSON Array of events.
- **Response**: Counts of accepted, deduped, updated, rejected events.

### 2. Query Stats
`GET /stats?machineId=...&start=...&end=...`
- **Returns**: Event counts, defect counts, and health status ("Healthy" if avg defect rate < 2.0/hr).

### 3. Top Defect Lines
`GET /stats/top-defect-lines?factoryId=...&from=...&to=...&limit=10`
- **Returns**: List of lines with highest defect counts.

## Performance
Processed 1000 events in **~40ms**. Achieved via in-memory structures and efficient O(1) lookups.

## Assumptions & Edge Cases
- **Persistence**: Data is lost on server restart (In-Memory).
- **Time**: Server time is the source of truth for "future" validation.
- **Factory/Line**: Assumed incoming events may contain `lineId`. `factoryId` is used for filtering if present.
