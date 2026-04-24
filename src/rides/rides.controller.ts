import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
  Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RidesService } from './rides.service';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    role: string;
  };
}

@Controller('rides')
@UseGuards(JwtAuthGuard)
export class RidesController {
  constructor(private readonly ridesService: RidesService) {}

  @Post('request')
  async requestRide(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      pickup: { lat: number; lng: number };
      destination: { lat: number; lng: number };
    },
  ) {
    return await this.ridesService.requestRide(
      req.user.userId,
      body.pickup,
      body.destination,
    );
  }

  @Post(':id/accept')
  async acceptRide(
    @Request() req: AuthenticatedRequest,
    @Param('id') rideId: string,
  ) {
    return await this.ridesService.acceptRide(req.user.userId, rideId);
  }

  @Get(':id')
  async getRide(@Param('id') rideId: string) {
    return await this.ridesService.getRide(rideId);
  }
}
