import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverProfile } from './driver-profile.entity';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class DriversService {
  constructor(
    @InjectRepository(DriverProfile)
    private readonly driverRepository: Repository<DriverProfile>,
    private readonly redisService: RedisService,
  ) {}

  async updateLocation(userId: string, lat: number, lng: number) {
    const driver = await this.driverRepository.findOne({ where: { userId } });
    if (!driver) throw new NotFoundException('Driver profile not found');

    driver.currentLat = lat;
    driver.currentLng = lng;
    await this.driverRepository.save(driver);

    // Update Redis GEO index
    await this.redisService.updateLocation(userId, lat, lng);
    return { success: true };
  }

  async toggleAvailability(userId: string, isAvailable: boolean) {
    const driver = await this.driverRepository.findOne({ where: { userId } });
    if (!driver) throw new NotFoundException('Driver profile not found');

    driver.isAvailable = isAvailable;
    await this.driverRepository.save(driver);

    // Update Redis availability
    await this.redisService.setAvailability(userId, isAvailable);
    return { success: true, isAvailable };
  }

  async getProfile(userId: string) {
    const driver = await this.driverRepository.findOne({ where: { userId } });
    if (!driver) throw new NotFoundException('Driver profile not found');
    return driver;
  }
}
