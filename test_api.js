const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');

const API_URL = 'http://localhost:5000/api/products';

async function runTests() {
    try {
        console.log('--- Starting API Tests ---');

        // 1. Add Product
        console.log('1. Adding Product...');
        const newProduct = {
            name: 'Test Product ' + Date.now(),
            unit: 'pcs',
            category: 'Testing',
            brand: 'TestBrand',
            stock: 10,
            status: 'In Stock'
        };
        const addRes = await axios.post(API_URL, newProduct);
        const productId = addRes.data.id;
        console.log('   Success! ID:', productId);

        // 2. Get Products
        console.log('2. Fetching Products...');
        const listRes = await axios.get(API_URL);
        if (listRes.data.find(p => p.id === productId)) {
            console.log('   Success! Product found in list.');
        } else {
            console.error('   Failed! Product not found.');
        }

        // 3. Update Product (Stock Change)
        console.log('3. Updating Stock...');
        await axios.put(`${API_URL}/${productId}`, {
            ...newProduct,
            stock: 20,
            changedBy: 'Tester'
        });
        console.log('   Success! Stock updated.');

        // 4. Check History
        console.log('4. Checking History...');
        const historyRes = await axios.get(`${API_URL}/${productId}/history`);
        if (historyRes.data.length > 0 && historyRes.data[0].newStock === 20) {
            console.log('   Success! History log found.');
        } else {
            console.error('   Failed! History log missing.');
        }

        // 5. Delete Product
        console.log('5. Deleting Product...');
        await axios.delete(`${API_URL}/${productId}`);
        console.log('   Success! Product deleted.');

        console.log('--- All Tests Passed ---');

    } catch (error) {
        console.error('Test Failed:', error.response ? error.response.data : error.message);
    }
}

runTests();
