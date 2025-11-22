const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'inventory.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initDb();
    }
});

function initDb() {
    db.serialize(() => {
        // Products Table
        db.run(`CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            unit TEXT,
            category TEXT,
            brand TEXT,
            stock INTEGER DEFAULT 0,
            status TEXT CHECK(status IN ('In Stock', 'Out of Stock')) DEFAULT 'Out of Stock',
            image TEXT
        )`);

        // Inventory Logs Table
        db.run(`CREATE TABLE IF NOT EXISTS inventory_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            productId INTEGER,
            oldStock INTEGER,
            newStock INTEGER,
            changedBy TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(productId) REFERENCES products(id)
        )`);
    });
}

module.exports = db;
