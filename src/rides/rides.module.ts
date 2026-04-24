import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RidesService } from './rides.service';
import { RidesController } from './rides.controller';
import { Ride } from './ride.entity';
import { User } from '../users/user.entity';
import { RedisModule } from '../redis/redis.module';
import { GatewayModule } from '../gateway/gateway.module';

@Module({
  imports: [TypeOrmModule.forFeature([Ride, User]), RedisModule, GatewayModule],
  providers: [RidesService],
  controllers: [RidesController],
})
export class RidesModule {}
