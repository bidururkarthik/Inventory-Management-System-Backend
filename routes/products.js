const express = require('express');
const router = express.Router();
const db = require('../database');
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');

// Multer setup for CSV upload
const upload = multer({ dest: 'uploads/' });

// GET /api/products - List all or search
router.get('/', (req, res) => {
    const { name } = req.query;
    let sql = 'SELECT * FROM products';
    const params = [];

    if (name) {
        sql += ' WHERE name LIKE ?';
        params.push(`%${name}%`);
    }

    sql += ' ORDER BY id DESC';

    db.all(sql, params, (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// GET /api/products/search - Explicit search endpoint (redundant but requested)
router.get('/search', (req, res) => {
    const { name } = req.query;
    if (!name) {
        return res.status(400).json({ error: "Query parameter 'name' is required" });
    }
    const sql = 'SELECT * FROM products WHERE name LIKE ?';
    db.all(sql, [`%${name}%`], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// POST /api/products - Add single product
router.post('/', (req, res) => {
    const { name, unit, category, brand, stock, status, image } = req.body;
    const sql = `INSERT INTO products (name, unit, category, brand, stock, status, image) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const params = [name, unit, category, brand, stock || 0, status || 'Out of Stock', image || ''];

    db.run(sql, params, function (err) {
        if (err) {
            res.status(400).json({ error: err.message });
            return;
        }
        res.json({
            id: this.lastID,
            name, unit, category, brand, stock, status, image
        });
    });
});

// PUT /api/products/:id - Update product
router.put('/:id', (req, res) => {
    const { id } = req.params;
    const { name, unit, category, brand, stock, status, image, changedBy } = req.body;

    // First get current stock to check for changes
    db.get('SELECT stock FROM products WHERE id = ?', [id], (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!row) {
            return res.status(404).json({ error: 'Product not found' });
        }

        const oldStock = row.stock;
        const newStock = stock !== undefined ? parseInt(stock) : oldStock;

        const sql = `UPDATE products SET name = ?, unit = ?, category = ?, brand = ?, stock = ?, status = ?, image = ? WHERE id = ?`;
        const params = [name, unit, category, brand, newStock, status, image, id];

        db.run(sql, params, function (err) {
            if (err) {
                return res.status(400).json({ error: err.message });
            }

            // Log inventory change if stock changed
            if (oldStock !== newStock) {
                const logSql = `INSERT INTO inventory_logs (productId, oldStock, newStock, changedBy) VALUES (?, ?, ?, ?)`;
                db.run(logSql, [id, oldStock, newStock, changedBy || 'System']);
            }

            res.json({ message: 'Product updated', changes: this.changes });
        });
    });
});

// DELETE /api/products/:id
router.delete('/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM products WHERE id = ?', [id], function (err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Deleted', changes: this.changes });
    });
});

// POST /api/products/import - CSV Import
router.post('/import', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const results = [];
    const duplicates = [];
    const addedIds = [];
    let skipped = 0;

    fs.createReadStream(req.file.path)
        .pipe(csv({
            mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim().toLowerCase()
        }))
        .on('data', (data) => {
            results.push(data);
        })
        .on('end', () => {
            // Process results
            const processRow = async (row) => {
                return new Promise((resolve) => {
                    // Check duplicate by name
                    db.get('SELECT id FROM products WHERE name = ? COLLATE NOCASE', [row.name], (err, existing) => {
                        if (existing) {
                            duplicates.push({ name: row.name, existingId: existing.id });
                            skipped++;
                            resolve();
                        } else {
                            const stock = row.stock ? parseInt(row.stock) : 0;
                            let status = row.status;

                            // Map common status variations to allowed values
                            if (status === 'Active') status = 'In Stock';
                            if (status === 'Inactive') status = 'Out of Stock';
                            if (stock > 0 && (!status || status === 'Out of Stock')) status = 'In Stock';
                            if (stock === 0) status = 'Out of Stock';

                            const sql = `INSERT INTO products (name, unit, category, brand, stock, status, image) VALUES (?, ?, ?, ?, ?, ?, ?)`;
                            const params = [
                                row.name,
                                row.unit,
                                row.category,
                                row.brand,
                                stock,
                                status,
                                row.image || ''
                            ];
                            db.run(sql, params, function (err) {
                                if (!err) {
                                    addedIds.push(this.lastID);
                                } else {
                                    console.error('Import Error for row:', row.name, err.message);
                                }
                                resolve();
                            });
                        }
                    });
                });
            };

            Promise.all(results.map(processRow)).then(() => {
                fs.unlinkSync(req.file.path); // Clean up
                res.json({ added: addedIds.length, addedIds, skipped, duplicates });
            });
        });
});

// GET /api/products/export - CSV Export
router.get('/export', (req, res) => {
    db.all('SELECT * FROM products', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }

        // Manual CSV generation
        const headers = ['id', 'name', 'unit', 'category', 'brand', 'stock', 'status', 'image'];
        const csvContent = [
            headers.join(','),
            ...rows.map(row => headers.map(field => JSON.stringify(row[field] || '')).join(','))
        ].join('\n');

        res.header('Content-Type', 'text/csv');
        res.attachment('products.csv');
        res.send(csvContent);
    });
});

// GET /api/products/:id/history
router.get('/:id/history', (req, res) => {
    const { id } = req.params;
    db.all('SELECT * FROM inventory_logs WHERE productId = ? ORDER BY timestamp DESC', [id], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

module.exports = router;
