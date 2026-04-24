import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ride, RideStatus } from './ride.entity';
import { RedisService } from '../redis/redis.service';
import { RideGateway } from '../gateway/ride.gateway';
import { User } from '../users/user.entity';

@Injectable()
export class RidesService {
  constructor(
    @InjectRepository(Ride)
    private readonly rideRepository: Repository<Ride>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly redisService: RedisService,
    private readonly rideGateway: RideGateway,
  ) {}

  async requestRide(
    riderId: string,
    pickup: { lat: number; lng: number },
    destination: { lat: number; lng: number },
  ) {
    // 1. Create ride record
    const ride = this.rideRepository.create({
      riderId,
      pickupLat: pickup.lat,
      pickupLng: pickup.lng,
      destinationLat: destination.lat,
      destinationLng: destination.lng,
      status: RideStatus.SEARCHING,
    });
    await this.rideRepository.save(ride);

    // 2. Find 3 nearest drivers
    const nearestDriverIds = await this.redisService.findNearestDrivers(
      pickup.lat,
      pickup.lng,
      10,
      3,
    );

    if (nearestDriverIds.length === 0) {
      ride.status = RideStatus.CANCELLED;
      await this.rideRepository.save(ride);
      throw new NotFoundException('No drivers available nearby');
    }

    // 3. Notify drivers via WebSocket
    this.rideGateway.notifyDrivers(nearestDriverIds, {
      rideId: ride.id,
      pickup,
      destination,
    });

    return { rideId: ride.id, notifiedDrivers: nearestDriverIds.length };
  }

  async acceptRide(driverId: string, rideId: string) {
    // 1. Atomically try to claim the ride in Redis (Handling Race Condition)
    const success = await this.redisService.acceptRideAtomic(rideId, driverId);

    if (success === 0) {
      throw new BadRequestException('Ride already taken by another driver');
    }

    // 2. Update Database
    const ride = await this.rideRepository.findOne({ where: { id: rideId } });
    if (!ride) throw new NotFoundException('Ride not found');

    ride.driverId = driverId;
    ride.status = RideStatus.ACCEPTED;
    await this.rideRepository.save(ride);

    // 3. Update Driver Availability in Redis
    await this.redisService.setAvailability(driverId, false);

    // 4. Notify Rider
    const driver = await this.userRepository.findOne({
      where: { id: driverId },
    });
    if (driver) {
      this.rideGateway.notifyRider(ride.riderId, 'ride-accepted', {
        rideId,
        driver: { id: driver.id, name: driver.name },
      });
    }

    // 5. Notify other drivers that the ride is taken
    // In a real app, we'd know who we notified. For now, we can broadcast or skip.
    // Let's assume we notify the 3 nearest again just to clear their UI if they haven't seen it.
    // Or better, the gateway handles rooms. For now, we'll just broadcast 'ride-taken' to all.
    this.rideGateway.server.emit('ride-taken', { rideId });

    return { success: true, ride };
  }

  async getRide(rideId: string) {
    return await this.rideRepository.findOne({
      where: { id: rideId },
      relations: ['rider', 'driver'],
    });
  }
}
