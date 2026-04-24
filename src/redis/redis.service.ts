import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService {
  constructor(@Inject('REDIS_CLIENT') private readonly redisClient: Redis) {}

  async updateLocation(
    driverId: string,
    lat: number,
    lng: number,
  ): Promise<void> {
    await this.redisClient.geoadd('drivers:locations', lng, lat, driverId);
  }

  async findNearestDrivers(
    lat: number,
    lng: number,
    radius: number = 10,
    limit: number = 3,
  ): Promise<string[]> {
    const results = await this.redisClient.geosearch(
      'drivers:locations',
      'FROMLONLAT',
      lng,
      lat,
      'BYRADIUS',
      radius,
      'km',
      'ASC',
      'COUNT',
      limit * 5,
    );

    const availableDrivers: string[] = [];
    for (const driverId of results as string[]) {
      if (await this.isAvailable(driverId)) {
        availableDrivers.push(driverId);
      }
      if (availableDrivers.length >= limit) break;
    }

    return availableDrivers;
  }

  async setAvailability(driverId: string, isAvailable: boolean): Promise<void> {
    await this.redisClient.set(
      `driver:${driverId}:available`,
      isAvailable ? '1' : '0',
    );
  }

  async isAvailable(driverId: string): Promise<boolean> {
    const val = await this.redisClient.get(`driver:${driverId}:available`);
    return val === '1';
  }

  /**
   * Atomic acceptance of a ride using Lua script to prevent race conditions.
   * Returns 1 if successful, 0 if ride already taken.
   */
  async acceptRideAtomic(rideId: string, driverId: string): Promise<number> {
    const script = `
      if redis.call('GET', KEYS[1]) == false then
        redis.call('SET', KEYS[1], ARGV[1], 'EX', 3600)
        return 1
      else
        return 0
      end
    `;
    const result = await this.redisClient.eval(
      script,
      1,
      `ride:${rideId}:driver`,
      driverId,
    );
    return result as number;
  }

  async getAssignedDriver(rideId: string): Promise<string | null> {
    return await this.redisClient.get(`ride:${rideId}:driver`);
  }
}
