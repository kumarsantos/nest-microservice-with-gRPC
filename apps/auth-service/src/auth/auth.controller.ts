import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import { AuthService } from './auth.service';
import { LoginDto } from 'src/dto/login.dto';
import { RegisterDto } from 'src/dto/register.dto';
import { JwtAuthGuard } from 'src/guards/jwt.guard';
import { Public } from 'src/decorators/public.decorator';
import {
  type AuthenticatedUser,
  CurrentUser,
} from 'src/decorators/current-user.decorator';

const grpcMethod = GrpcMethod as (
  service: string,
  method: string,
) => MethodDecorator;

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Public()
  register(
    @Body() registerReq: RegisterDto,
  ): ReturnType<AuthService['register']> {
    return this.authService.register(registerReq);
  }

  @Post('login')
  @Public()
  login(@Body() loginReq: LoginDto): ReturnType<AuthService['login']> {
    return this.authService.login(loginReq);
  }

  @Get('me')
  me(@CurrentUser() currentUser: AuthenticatedUser): AuthenticatedUser {
    return currentUser;
  }

  @grpcMethod('AuthService', 'ValidateToken') //ValidateToken gRPC method from shared proto file
  @Public()
  ValidateToken(data: { token: string }) {
    console.log({ data });
    return this.authService.validateToken(data.token);
  }
}
