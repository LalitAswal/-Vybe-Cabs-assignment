const axios = require('axios');
const io = require('socket.io-client');
const autocannon = require('autocannon');

const BASE_URL = 'http://localhost:3000';

async function setupTestData() {
  console.log('Setting up test data...');
  // Create a base driver and rider for the load test
  const timestamp = Date.now();
  const riderEmail = `rider_${timestamp}@load.com`;
  const driverEmail = `driver_${timestamp}@load.com`;

  await axios.post(`${BASE_URL}/auth/register`, { name: 'Load Rider', email: riderEmail, password: 'password', role: 'rider' }).catch(() => {});
  await axios.post(`${BASE_URL}/auth/register`, { name: 'Load Driver', email: driverEmail, password: 'password', role: 'driver' }).catch(() => {});

  const riderLogin = await axios.post(`${BASE_URL}/auth/login`, { email: riderEmail, password: 'password' });
  const driverLogin = await axios.post(`${BASE_URL}/auth/login`, { email: driverEmail, password: 'password' });

  return {
    riderToken: riderLogin.data.access_token,
    driverToken: driverLogin.data.access_token,
    driverId: driverLogin.data.user.id
  };
}

async function runAllLoadTests() {
  const { riderToken, driverToken, driverId } = await setupTestData();

  // 1. HTTP Load Test (Auth, Drivers, Rides)
  console.log('\n--- 1. HTTP API Load Test (Register/Login/Rides) ---');
  const httpResult = await autocannon({
    url: BASE_URL,
    connections: 100,
    duration: 10,
    requests: [
      { method: 'POST', path: '/auth/login', body: JSON.stringify({ email: `driver_${Date.now()}@load.com`, password: 'password' }), headers: { 'content-type': 'application/json' } },
      { method: 'GET', path: '/drivers/profile', headers: { Authorization: `Bearer ${driverToken}` } },
      { method: 'POST', path: '/rides/request', body: JSON.stringify({ pickup: { lat: 10, lng: 10 }, destination: { lat: 11, lng: 11 } }), headers: { Authorization: `Bearer ${riderToken}`, 'content-type': 'application/json' } }
    ]
  });
  console.log(autocannon.printResult(httpResult));

  // 2. WebSocket Load Test
  console.log('\n--- 2. WebSocket Load Test (Location Updates) ---');
  console.log('Simulating 500 concurrent drivers updating location via WS...');
  
  const numDrivers = 500;
  const sockets = [];
  let updateCount = 0;

  const startTime = Date.now();
  for (let i = 0; i < numDrivers; i++) {
    const socket = io(BASE_URL);
    socket.on('connect', () => {
      socket.emit('register', driverId);
      // Simulate periodic updates
      const interval = setInterval(() => {
        socket.emit('update-location', { userId: driverId, lat: 12.9 + Math.random(), lng: 77.5 + Math.random() });
        updateCount++;
      }, 100); // 10 updates per second per driver
      socket._interval = interval;
    });
    sockets.push(socket);
  }

  // Run for 10 seconds
  await new Promise(r => setTimeout(r, 10000));
  
  const duration = (Date.now() - startTime) / 1000;
  console.log(`WebSocket Results:`);
  console.log(`- Concurrent Driver Connections: ${numDrivers}`);
  console.log(`- Total Location Updates Sent: ${updateCount}`);
  console.log(`- Updates per Second: ${(updateCount / duration).toFixed(2)}`);

  // Cleanup
  sockets.forEach(s => {
    clearInterval(s._interval);
    s.disconnect();
  });

  console.log('\n--- Full Load Test Finished ---');
  process.exit(0);
}

runAllLoadTests().catch(err => {
  console.error(err);
  process.exit(1);
});
