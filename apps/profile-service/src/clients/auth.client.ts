import {
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { firstValueFrom, Observable } from 'rxjs';
import { CircuitBreaker } from '../common/circuit-breaker';

import { Client, Transport } from '@nestjs/microservices';
import type { ClientGrpc } from '@nestjs/microservices';
import { join } from 'path';

interface AuthGrpcService {
  validateToken(data: { token: string }): Observable<{
    valid: boolean;
    userId: string;
    email: string;
    error?: string;
  }>;
}

@Injectable()
export class AuthClient implements OnModuleInit {
  @Client({
    transport: Transport.GRPC,
    options: {
      package: 'auth',
      protoPath: join(process.cwd(), '../../libs/shared/src/proto/auth.proto'),
      url: process.env.AUTH_SERVICE_GRPC_URL ?? 'localhost:5001',
    },
  })
  private client!: ClientGrpc;
  private authService!: AuthGrpcService;

  private circuitBreaker = new CircuitBreaker(5, 10000); // 5 failures, 10 seconds timeout

  onModuleInit() {
    // getService is called here to ensure that the gRPC client is initialized before we use it
    this.authService = this.client.getService<AuthGrpcService>('AuthService');
  }

  async validateToken(token: string): Promise<{
    valid: boolean;
    userId: string;
    email: string;
    error?: string;
  }> {
    const result = await this.circuitBreaker.execute(() =>
      firstValueFrom(this.authService.validateToken({ token })),
    );
    if (!result.valid) {
      throw new UnauthorizedException(result.error || 'Invalid token');
    }
    return result;
  }
}
