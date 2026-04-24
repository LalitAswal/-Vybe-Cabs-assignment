import { Test, TestingModule } from '@nestjs/testing';
import { RidesService } from './rides.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ride, RideStatus } from './ride.entity';
import { User } from '../users/user.entity';
import { RedisService } from '../redis/redis.service';
import { RideGateway } from '../gateway/ride.gateway';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('RidesService', () => {
  let service: RidesService;

  const mockRideRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
  };

  const mockUserRepository = {
    findOne: jest.fn(),
  };

  const mockRedisService = {
    findNearestDrivers: jest.fn(),
    acceptRideAtomic: jest.fn(),
    setAvailability: jest.fn(),
  };

  const mockRideGateway = {
    notifyDrivers: jest.fn(),
    notifyRider: jest.fn(),
    server: { emit: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RidesService,
        { provide: getRepositoryToken(Ride), useValue: mockRideRepository },
        { provide: getRepositoryToken(User), useValue: mockUserRepository },
        { provide: RedisService, useValue: mockRedisService },
        { provide: RideGateway, useValue: mockRideGateway },
      ],
    }).compile();

    service = module.get<RidesService>(RidesService);
  });

  describe('requestRide', () => {
    it('should request a ride and notify drivers', async () => {
      const pickup = { lat: 1, lng: 1 };
      const destination = { lat: 2, lng: 2 };
      const ride = { id: 'ride1' };

      mockRideRepository.create.mockReturnValue(ride);
      mockRedisService.findNearestDrivers.mockResolvedValue(['d1', 'd2']);

      const result = await service.requestRide('r1', pickup, destination);

      expect(result.rideId).toBe('ride1');
      expect(mockRideGateway.notifyDrivers).toHaveBeenCalled();
    });

    it('should throw NotFoundException if no drivers nearby', async () => {
      mockRedisService.findNearestDrivers.mockResolvedValue([]);
      await expect(
        service.requestRide('r1', { lat: 1, lng: 1 }, { lat: 2, lng: 2 }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('acceptRide', () => {
    it('should successfully accept a ride (winner)', async () => {
      mockRedisService.acceptRideAtomic.mockResolvedValue(1);
      const ride = {
        id: 'ride1',
        riderId: 'rider1',
        status: RideStatus.SEARCHING,
      };
      mockRideRepository.findOne.mockResolvedValue(ride);
      mockUserRepository.findOne.mockResolvedValue({
        id: 'd1',
        name: 'Driver 1',
      });

      const result = await service.acceptRide('d1', 'ride1');

      expect(result.success).toBe(true);
      expect(ride.status).toBe(RideStatus.ACCEPTED);
      expect(mockRideGateway.notifyRider).toHaveBeenCalled();
    });

    it('should throw BadRequestException if ride already taken', async () => {
      mockRedisService.acceptRideAtomic.mockResolvedValue(0);
      await expect(service.acceptRide('d1', 'ride1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
