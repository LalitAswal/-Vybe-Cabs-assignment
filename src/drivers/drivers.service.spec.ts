import { Test, TestingModule } from '@nestjs/testing';
import { DriversService } from './drivers.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DriverProfile } from './driver-profile.entity';
import { RedisService } from '../redis/redis.service';
import { NotFoundException } from '@nestjs/common';

describe('DriversService', () => {
  let service: DriversService;

  const mockDriverRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockRedisService = {
    updateLocation: jest.fn(),
    setAvailability: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriversService,
        {
          provide: getRepositoryToken(DriverProfile),
          useValue: mockDriverRepository,
        },
        { provide: RedisService, useValue: mockRedisService },
      ],
    }).compile();

    service = module.get<DriversService>(DriversService);
  });

  it('should update driver location', async () => {
    const driver = { userId: '1', currentLat: 0, currentLng: 0 };
    mockDriverRepository.findOne.mockResolvedValue(driver);

    const result = await service.updateLocation('1', 12.9, 77.5);

    expect(result.success).toBe(true);
    expect(driver.currentLat).toBe(12.9);
    expect(mockRedisService.updateLocation).toHaveBeenCalledWith(
      '1',
      12.9,
      77.5,
    );
  });

  it('should throw NotFoundException if driver not found', async () => {
    mockDriverRepository.findOne.mockResolvedValue(null);
    await expect(service.updateLocation('1', 12, 77)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should toggle availability', async () => {
    const driver = { userId: '1', isAvailable: true };
    mockDriverRepository.findOne.mockResolvedValue(driver);

    await service.toggleAvailability('1', false);

    expect(driver.isAvailable).toBe(false);
    expect(mockRedisService.setAvailability).toHaveBeenCalledWith('1', false);
  });
});
