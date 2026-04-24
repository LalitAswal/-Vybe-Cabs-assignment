# Driver Matching System

A real-time ride-hailing backend built with NestJS, PostgreSQL, Redis, and Socket.IO.

## Overview

This project simulates a driver matching backend with:
- Rider ride requests
- Geospatial driver search via Redis GEO
- Real-time driver notifications using Socket.IO
- Race-condition-safe ride acceptance using Redis atomic operations
- User authentication with JWT

## Technology Stack

- **NestJS**: Application framework
- **TypeORM**: PostgreSQL ORM
- **PostgreSQL**: Persistent storage
- **Redis**: Geo-search + concurrency control
- **Socket.IO**: Real-time events
- **Docker Compose**: Local infrastructure

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Start the database services

Make sure Docker Desktop is running, then start services:

```bash
docker-compose up -d
```

This starts:
- `driver-matching-postgres` on local port `5433`
- `driver-matching-redis` on local port `6379`

### 3. Environment configuration

The project reads configuration from `.env`.

Example values already defined in `.env`:

```env
PORT=3000
DATABASE_HOST=localhost
DATABASE_PORT=5433
DATABASE_USER=user
DATABASE_PASSWORD=password
DATABASE_NAME=driver_matching
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=May_Your_Coffee_Kick_in_Before_Reality_Does
JWT_EXPIRATION=3600s
```

### 4. Run the app

```bash
npm run start:dev
```

The API runs on:

- `http://localhost:3000`

## Database connection

The service uses `src/database/database.module.ts` and environment variables to connect to PostgreSQL.

For local access in DBeaver or another client, use:

- Host: `localhost`
- Port: `5433`
- Database: `driver_matching`
- Username: `user`
- Password: `password`

> If PostgreSQL was started via Docker Compose, the connection port is `5433`, not the default `5432`.

## API Routes

### Authentication

- `POST /auth/register`
  - body: `{ "email": string, "password": string, "role": "driver" | "rider" }`
- `POST /auth/login`
  - body: `{ "email": string, "password": string }`
  - returns JWT token

### Driver actions (authenticated)

All `/drivers/*` routes require `Authorization: Bearer <token>`.

- `PATCH /drivers/location`
  - body: `{ "lat": number, "lng": number }`
  - updates driver location
- `PATCH /drivers/availability`
  - body: `{ "isAvailable": boolean }`
  - marks driver available/unavailable
- `GET /drivers/profile`
  - returns driver profile

### Ride actions (authenticated)

All `/rides/*` routes require `Authorization: Bearer <token>`.

- `POST /rides/request`
  - body:
    ```json
    {
      "pickup": { "lat": number, "lng": number },
      "destination": { "lat": number, "lng": number }
    }
    ```
  - creates a ride request and notifies nearest drivers
- `POST /rides/:id/accept`
  - accepts a ride by ride ID
- `GET /rides/:id`
  - fetches ride details

## Real-time WebSocket events

The real-time logic is handled in `src/gateway/ride.gateway.ts`.

### Client events

- `register`
  - payload: `userId`
  - registers socket id for a user
- `update-location`
  - payload: `{ userId, lat, lng }`
  - updates location in Redis

### Server events

- `ride-request`
  - sent to drivers when a ride is available
- `ride-taken`
  - sent to drivers after a ride is assigned

## Architecture & Approach

### Design Overview

The system is built with a focus on **real-time driver matching** and **race-condition-safe concurrent operations**. The architecture leverages multiple technologies for specific purposes:

1. **PostgreSQL**: Persistent storage for users, drivers, and ride history
2. **Redis**: High-performance geospatial search (Redis GEO) and atomic operations for concurrency control
3. **Socket.IO**: Real-time bidirectional communication with drivers
4. **NestJS**: Modular, scalable backend framework with dependency injection

### Race Condition Handling

The most critical challenge in ride-hailing systems is the **double-acceptance problem**: when multiple drivers attempt to accept the same ride simultaneously, only one should win while others receive immediate notification.

#### Problem
Without proper handling, multiple drivers could be assigned to a single ride due to the inherent delay in distributed systems.

#### Solution: Redis Atomic Operations

The system uses **Redis GETEX and SET operations with atomic checks** to ensure race-condition safety:

1. **Ride Request Storage**: When a ride is requested, it's stored in Redis with an initial status: `pending`
2. **Atomic Acceptance Check**: 
   - Driver attempts to accept a ride by checking the current status
   - Uses Redis atomic operation: if status is `pending`, immediately set it to `accepted_by_<driver_id>`
   - This operation is atomic at the Redis level—no two drivers can succeed simultaneously
3. **Winner Determination**: Only the first driver whose operation succeeds wins the ride
4. **Loser Notification**: Drivers whose operation fails immediately receive a `ride-taken` WebSocket event

#### Key Implementation Details

- **Redis GETEX with SET**: Atomically retrieves the current value and sets a new one, ensuring no race condition window
- **WebSocket Real-time Feedback**: Failed acceptance attempts immediately notify drivers, allowing them to move to the next ride
- **Fallback to Geospatial Search**: If a ride remains unaccepted (all drivers decline), the system re-broadcasts via `Redis GEO` for the next batch of nearby drivers

#### Why This Works

- **No Database Locks**: Redis operations are single-threaded and atomic, eliminating the need for expensive database locks
- **High Performance**: Redis operations complete in microseconds, enabling instant acceptance confirmation
- **Scalability**: Supports hundreds of concurrent acceptance attempts without bottlenecks
- **Fairness**: First-come, first-served basis ensures consistent and predictable behavior

## Testing

### Unit and Integration Tests

Run the test suite:

```bash
npm test
```

A manual test sequence is available in `test-flow.js`:

```bash
Qnode test-flow.js
```

### API Testing with Postman

Import the Postman collection to test all API endpoints:

1. Open Postman
2. Click **Import** and select `driver-matching.postman_collection.json`
3. The collection includes:
   - Authentication endpoints (register, login)
   - Driver actions (location updates, availability)
   - Ride operations (request, accept)
   - WebSocket event tests

Use the pre-configured requests to manually test the API endpoints.

### Load Testing with Autocannon

Run performance tests to simulate concurrent users and measure request/response times:

#### Basic Load Test

```bash
node load-test.js
```

Tests basic ride request acceptance flow with concurrent drivers attempting to accept the same ride.

#### Full Load Test

```bash
node load-test-all.js
```

Comprehensive load test covering all major operations:
- User registration
- Ride requests
- Driver acceptance
- Location updates
- Concurrent ride acceptance scenarios

#### Custom Autocannon Test

You can run custom autocannon tests. Example:

```bash
autocannon http://localhost:3000/health -c 10 -d 30 -R 100
```

- `-c 10`: 10 concurrent connections
- `-d 30`: Duration of 30 seconds
- `-R 100`: 100 requests per second
