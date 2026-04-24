import { Module } from '@nestjs/common';
import { RideGateway } from './ride.gateway';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [RedisModule],
  providers: [RideGateway],
  exports: [RideGateway],
})
export class GatewayModule {}
