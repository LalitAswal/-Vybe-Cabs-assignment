import {
  Body,
  Controller,
  Get,
  Patch,
  UseGuards,
  Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DriversService } from './drivers.service';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    role: string;
  };
}

@Controller('drivers')
@UseGuards(JwtAuthGuard)
export class DriversController {
  constructor(private readonly driversService: DriversService) {}

  @Patch('location')
  async updateLocation(
    @Request() req: AuthenticatedRequest,
    @Body() body: { lat: number; lng: number },
  ) {
    return await this.driversService.updateLocation(
      req.user.userId,
      body.lat,
      body.lng,
    );
  }

  @Patch('availability')
  async toggleAvailability(
    @Request() req: AuthenticatedRequest,
    @Body() body: { isAvailable: boolean },
  ) {
    return await this.driversService.toggleAvailability(
      req.user.userId,
      body.isAvailable,
    );
  }

  @Get('profile')
  async getProfile(@Request() req: AuthenticatedRequest) {
    return await this.driversService.getProfile(req.user.userId);
  }
}
