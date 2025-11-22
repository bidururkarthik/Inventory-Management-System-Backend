const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

async function runImport() {
    const form = new FormData();
    const filePath = path.join(__dirname, 'test_import.csv');
    form.append('file', fs.createReadStream(filePath));

    try {
        const response = await axios.post('http://localhost:5000/api/products/import', form, {
            headers: {
                ...form.getHeaders()
            }
        });
        console.log('Import Response:', response.data);
    } catch (error) {
        console.error('Import Error:', error.response ? error.response.data : error.message);
    }
}

runImport();
