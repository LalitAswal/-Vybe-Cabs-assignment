const axios = require('axios');
const io = require('socket.io-client');

const BASE_URL = 'http://localhost:3000';
const WS_URL = 'http://localhost:3000';

async function test() {
  console.log('--- Starting Driver Matching System Test ---');

  try {
    // 1. Register Users
    console.log('1. Registering rider and 3 drivers...');
    const rider = { name: 'Rider 1', email: 'rider@test.com', password: 'password123', role: 'rider' };
    const drivers = [
      { name: 'Driver 1', email: 'driver1@test.com', password: 'password123', role: 'driver', vehicleInfo: 'Tesla' },
      { name: 'Driver 2', email: 'driver2@test.com', password: 'password123', role: 'driver', vehicleInfo: 'BMW' },
      { name: 'Driver 3', email: 'driver3@test.com', password: 'password123', role: 'driver', vehicleInfo: 'Audi' },
    ];

    try {
        await axios.post(`${BASE_URL}/auth/register`, rider);
        for (const d of drivers) await axios.post(`${BASE_URL}/auth/register`, d);
    } catch (e) {
        console.log('Users might already exist, skipping registration error.');
    }

    // 2. Login
    console.log('2. Logging in...');
    const riderRes = await axios.post(`${BASE_URL}/auth/login`, { email: rider.email, password: rider.password });
    const riderToken = riderRes.data.access_token;
    const riderId = riderRes.data.user.id;

    const driverTokens = [];
    for (const d of drivers) {
      const res = await axios.post(`${BASE_URL}/auth/login`, { email: d.email, password: d.password });
      driverTokens.push({ token: res.data.access_token, id: res.data.user.id });
    }

    // 3. Connect Sockets and Register
    console.log('3. Connecting WebSockets...');
    const sockets = [];
    driverTokens.forEach((dt, i) => {
      const socket = io(WS_URL);
      socket.on('connect', () => {
        socket.emit('register', dt.id);
        console.log(`Driver ${i + 1} socket connected`);
      });
      socket.on('ride-request', (data) => {
        console.log(`Driver ${i + 1} received ride-request: ${data.rideId}`);
      });
      socket.on('ride-taken', (data) => {
        console.log(`Driver ${i + 1} notified: Ride ${data.rideId} is taken`);
      });
      sockets.push(socket);
    });

    // 4. Update Driver Locations and Availability
    console.log('4. Updating driver locations...');
    for (const dt of driverTokens) {
      await axios.patch(`${BASE_URL}/drivers/location`, { lat: 12.9716, lng: 77.5946 }, {
        headers: { Authorization: `Bearer ${dt.token}` }
      });
      await axios.patch(`${BASE_URL}/drivers/availability`, { isAvailable: true }, {
        headers: { Authorization: `Bearer ${dt.token}` }
      });
    }

    // 5. Request Ride
    console.log('5. Requesting ride...');
    const rideRes = await axios.post(`${BASE_URL}/rides/request`, {
      pickup: { lat: 12.9717, lng: 77.5947 },
      destination: { lat: 12.9800, lng: 77.6000 }
    }, {
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    const rideId = rideRes.data.rideId;
    console.log(`Ride requested: ${rideId}`);

    // Wait a bit for WS events
    await new Promise(r => setTimeout(r, 2000));

    // 6. Simultaneous Accept (Race Condition Test)
    console.log('6. Simulating race condition: All 3 drivers accept simultaneously...');
    const acceptResults = await Promise.allSettled(
      driverTokens.map(dt => 
        axios.post(`${BASE_URL}/rides/${rideId}/accept`, {}, {
          headers: { Authorization: `Bearer ${dt.token}` }
        })
      )
    );

    let successCount = 0;
    let failureCount = 0;

    acceptResults.forEach((res, i) => {
      if (res.status === 'fulfilled') {
        successCount++;
        console.log(`Driver ${i + 1} SUCCESS`);
      } else {
        failureCount++;
        console.log(`Driver ${i + 1} FAILED: ${res.reason.response?.data?.message || res.reason.message}`);
      }
    });

    console.log(`Summary: ${successCount} successful, ${failureCount} failed.`);
    if (successCount === 1) {
      console.log('✅ RACE CONDITION TEST PASSED: Only one driver assigned.');
    } else {
      console.log('❌ RACE CONDITION TEST FAILED: Multiple or zero drivers assigned.');
    }

    // 7. Cleanup
    sockets.forEach(s => s.disconnect());
    console.log('--- Test Finished ---');
    process.exit(0);

  } catch (error) {
    console.error('Test failed:', error.response?.data || error.message);
    process.exit(1);
  }
}

test();
