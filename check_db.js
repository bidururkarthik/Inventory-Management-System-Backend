const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./inventory.db');

db.all("SELECT * FROM products", [], (err, rows) => {
    if (err) {
        console.error(err);
        return;
    }
    console.log("Existing Products:", rows);
    db.close();
});
