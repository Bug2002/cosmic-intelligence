const fs = require('fs');
const path = require('path');

async function testCache() {
    console.log("Fetching APOD...");
    await fetch('http://localhost:3004/api/nasa/apod');
    console.log("Fetching Mars...");
    await fetch('http://localhost:3004/api/nasa/mars');
    console.log("Fetching EPIC...");
    await fetch('http://localhost:3004/api/nasa/epic');
    console.log("Fetching NEO...");
    await fetch('http://localhost:3004/api/nasa/neo');

    console.log("\n--- Checking .cache directory ---");
    const cacheDir = path.join(__dirname, '.cache');
    if (fs.existsSync(cacheDir)) {
        const files = fs.readdirSync(cacheDir);
        files.forEach(file => {
            const stats = fs.statSync(path.join(cacheDir, file));
            console.log(`- ${file} (${(stats.size / 1024).toFixed(2)} KB)`);
        });
    } else {
        console.log(".cache directory not found!");
    }
}

testCache();
