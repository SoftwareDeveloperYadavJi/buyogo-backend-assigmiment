const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER || 'user',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'backend_intern',
    password: process.env.DB_PASSWORD || 'password',
    port: process.env.DB_PORT || 5432,
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
    process.exit(-1);
});

// Initialize Schema
const initDb = async () => {
    const client = await pool.connect();
    try {
        console.log('Initializing Database Schema...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS events (
                event_id TEXT PRIMARY KEY,
                machine_id TEXT NOT NULL,
                event_time TIMESTAMP WITH TIME ZONE NOT NULL,
                received_time TIMESTAMP WITH TIME ZONE NOT NULL,
                duration_ms INTEGER,
                defect_count INTEGER,
                line_id TEXT,
                payload_hash TEXT 
            );
            
            CREATE INDEX IF NOT EXISTS idx_events_machine_time ON events(machine_id, event_time);
            CREATE INDEX IF NOT EXISTS idx_events_factory_time ON events(line_id, event_time); -- Assuming line_id helps with factory queries
        `);
        console.log('Database Schema Initialized.');
    } catch (err) {
        console.error('Failed to initialize DB:', err);
    } finally {
        client.release();
    }
};

module.exports = {
    pool,
    initDb
};
