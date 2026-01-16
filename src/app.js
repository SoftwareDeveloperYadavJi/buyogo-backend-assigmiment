const express = require('express');
const bodyParser = require('body-parser');
const eventRoutes = require('./routes/eventRoutes');
const { initDb } = require('./config/db');

const app = express();

// Init DB
initDb();

app.use(bodyParser.json({ limit: '10mb' }));

// Use routes
app.use('/', eventRoutes);

module.exports = app;
