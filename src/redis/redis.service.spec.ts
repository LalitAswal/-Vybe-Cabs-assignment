import { Test, TestingModule } from '@nestjs/testing';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;
  const mockRedisClient = {
    geoadd: jest.fn(),
    geosearch: jest.fn(),
    set: jest.fn(),
    get: jest.fn(),
    eval: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisService,
        {
          provide: 'REDIS_CLIENT',
          useValue: mockRedisClient,
        },
      ],
    }).compile();

    service = module.get<RedisService>(RedisService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('updateLocation', () => {
    it('should call geoadd with correct parameters', async () => {
      await service.updateLocation('driver1', 12.9716, 77.5946);
      expect(mockRedisClient.geoadd).toHaveBeenCalledWith(
        'drivers:locations',
        77.5946,
        12.9716,
        'driver1',
      );
    });
  });

  describe('findNearestDrivers', () => {
    it('should call geosearch and return driver ids', async () => {
      mockRedisClient.geosearch.mockResolvedValue(['driver1', 'driver2']);
      mockRedisClient.get.mockResolvedValue('1'); // Mock available status
      const result = await service.findNearestDrivers(12.9716, 77.5946);
      expect(result).toEqual(['driver1', 'driver2']);
      expect(mockRedisClient.geosearch).toHaveBeenCalled();
    });
  });

  describe('acceptRideAtomic', () => {
    it('should return 1 when Lua script succeeds', async () => {
      mockRedisClient.eval.mockResolvedValue(1);
      const result = await service.acceptRideAtomic('ride1', 'driver1');
      expect(result).toBe(1);
      expect(mockRedisClient.eval).toHaveBeenCalled();
    });

    it('should return 0 when Lua script fails (already taken)', async () => {
      mockRedisClient.eval.mockResolvedValue(0);
      const result = await service.acceptRideAtomic('ride1', 'driver1');
      expect(result).toBe(0);
    });
  });
});
