const autocannon = require('autocannon');
const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

async function runLoadTest() {
  console.log('--- Setting up Load Test ---');

  try {
    // 1. Create a Rider and a Ride
    console.log('Creating rider and requesting a ride...');
    const riderEmail = `rider_load_${Date.now()}@test.com`;
    await axios.post(`${BASE_URL}/auth/register`, {
      name: 'Load Rider',
      email: riderEmail,
      password: 'password123',
      role: 'rider'
    });
    
    const riderLogin = await axios.post(`${BASE_URL}/auth/login`, {
      email: riderEmail,
      password: 'password123'
    });
    const riderToken = riderLogin.data.access_token;

    // 2. Create 5 Drivers so they are "nearby"
    console.log('Creating 5 drivers...');
    const driverTokens = [];
    for (let i = 0; i < 5; i++) {
      const email = `driver_load_${i}_${Date.now()}@test.com`;
      await axios.post(`${BASE_URL}/auth/register`, {
        name: `Driver ${i}`,
        email: email,
        password: 'password123',
        role: 'driver'
      });
      const login = await axios.post(`${BASE_URL}/auth/login`, {
        email: email,
        password: 'password123'
      });
      const token = login.data.access_token;
      
      // Update location so they are eligible
      await axios.patch(`${BASE_URL}/drivers/location`, { lat: 10, lng: 10 }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      await axios.patch(`${BASE_URL}/drivers/availability`, { isAvailable: true }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      driverTokens.push(token);
    }

    const rideRes = await axios.post(`${BASE_URL}/rides/request`, {
      pickup: { lat: 10.001, lng: 10.001 },
      destination: { lat: 11, lng: 11 }
    }, {
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    const rideId = rideRes.data.rideId;
    console.log(`Ride created: ${rideId}`);

    // 3. Run Autocannon
    console.log('--- Starting Autocannon Load Test ---');
    console.log('Simulating 100 concurrent requests to accept the same ride...');

    const instance = autocannon({
      url: `${BASE_URL}/rides/${rideId}/accept`,
      connections: 500, // 500 concurrent connections
      duration: 5,     // 5 seconds
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${driverTokens[0]}` // Using one token for simplicity in load, 
                                                     // though in reality drivers have different tokens.
                                                     // The race condition check is on Ride ID, so this works.
      }
    }, (err, result) => {
      if (err) console.error(err);
      console.log('--- Load Test Result ---');
      console.log(`Total Requests: ${result.requests.total}`);
      console.log(`2xx Responses (Success): ${result['2xx']}`);
      console.log(`4xx Responses (Already Taken): ${result['4xx']}`);
      
      if (result['2xx'] === 1) {
        console.log('✅ PASS: Exactly 1 driver assigned despite high load.');
      } else if (result['2xx'] > 1) {
        console.log('❌ FAIL: Multiple drivers were assigned. Race condition bug found!');
      } else {
        console.log('ℹ️ Note: 0 successes might mean the ride was already taken or test config issue.');
      }
    });

    autocannon.track(instance, { renderProgressBar: true });

  } catch (error) {
    console.error('Setup failed:', error.response?.data || error.message);
  }
}

runLoadTest();
