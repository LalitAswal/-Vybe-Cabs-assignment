import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RedisService } from '../redis/redis.service';
@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class RideGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private userSockets = new Map<string, string>();

  constructor(private readonly redisService: RedisService) {}

  handleConnection() {
    // Authentication is handled by the guard, but we need the userId
    // for mapping. For simplicity, we'll extract it from the token
    // in a more robust way in production.
  }

  handleDisconnect(client: Socket) {
    for (const [userId, socketId] of this.userSockets.entries()) {
      if (socketId === client.id) {
        this.userSockets.delete(userId);
        break;
      }
    }
  }

  @SubscribeMessage('register')
  handleRegister(client: Socket, userId: string) {
    this.userSockets.set(userId, client.id);
    return { success: true };
  }

  @SubscribeMessage('update-location')
  async handleUpdateLocation(
    client: Socket,
    payload: { userId: string; lat: number; lng: number },
  ) {
    await this.redisService.updateLocation(
      payload.userId,
      payload.lat,
      payload.lng,
    );
    return { success: true };
  }

  notifyDrivers(driverIds: string[], rideData: any) {
    driverIds.forEach((driverId) => {
      const socketId = this.userSockets.get(driverId);
      if (socketId) {
        this.server.to(socketId).emit('ride-request', rideData);
      }
    });
  }

  notifyRider(riderId: string, event: string, data: any) {
    const socketId = this.userSockets.get(riderId);
    if (socketId) {
      this.server.to(socketId).emit(event, data);
    }
  }

  notifyTaken(driverIds: string[], rideId: string) {
    driverIds.forEach((driverId) => {
      const socketId = this.userSockets.get(driverId);
      if (socketId) {
        this.server.to(socketId).emit('ride-taken', { rideId });
      }
    });
  }
}
