import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthClient } from '../../clients/auth.client';
import { Request } from 'express';

export interface GrpcAuthenticatedUser {
  valid: boolean;
  userId: string;
  email: string;
  error?: string;
}

export interface RequestWithUser extends Request {
  user: GrpcAuthenticatedUser;
}

@Injectable()
export class GrpcAuthGuard implements CanActivate {
  constructor(private readonly authClient: AuthClient) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = request.headers['authorization'];
    if (!authHeader) {
      throw new UnauthorizedException('Authorization token is missing');
    }
    const [bearer, token] = authHeader.split(' ');
    if (bearer !== 'Bearer' || !token) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    try {
      const user = await this.authClient.validateToken(token);
      request.user = user;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid authorization token');
    }
  }
}
