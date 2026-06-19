const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize SQLite Database
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        
        // Create table if it doesn't exist
        db.run(`CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pushup INTEGER,
            squat INTEGER,
            jump_rope INTEGER,
            situp INTEGER,
            posture_score INTEGER,
            avg_bpm INTEGER,
            calories REAL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`, (err) => {
            if (err) {
                console.error('Error creating table:', err.message);
            }
        });
    }
});

// API ENDPOINTS

// 1. Save Session Data
// It is best practice to use a REST API (POST) for one-time data submission rather than WebSockets
app.post('/api/sessions', (req, res) => {
    const { pushup, squat, jump_rope, situp, posture_score, avg_bpm, calories } = req.body;

    // Validation
    if (pushup === undefined || squat === undefined || jump_rope === undefined || situp === undefined || posture_score === undefined || avg_bpm === undefined || calories === undefined) {
        return res.status(400).json({ error: 'Missing required session data fields.' });
    }

    const query = `INSERT INTO sessions (pushup, squat, jump_rope, situp, posture_score, avg_bpm, calories) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    db.run(query, [pushup, squat, jump_rope, situp, posture_score, avg_bpm, calories], function(err) {
        if (err) {
            console.error('Error saving session:', err.message);
            return res.status(500).json({ error: 'Failed to save session data.' });
        }
        res.status(201).json({
            message: 'Session saved successfully!',
            sessionId: this.lastID
        });
    });
});

// 2. Get Session History
app.get('/api/sessions', (req, res) => {
    const query = `SELECT * FROM sessions ORDER BY created_at DESC`;
    db.all(query, [], (err, rows) => {
        if (err) {
            console.error('Error retrieving sessions:', err.message);
            return res.status(500).json({ error: 'Failed to retrieve history.' });
        }
        res.status(200).json({
            data: rows
        });
    });
});

// Start Server
app.listen(PORT, () => {
    console.log(`Backend server is running on http://localhost:${PORT}`);
});
// Restart trigger
