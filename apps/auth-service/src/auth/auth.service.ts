import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { AuthRepository } from 'src/auth/auth.repository';
import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';

import { db } from 'src/db';
import { User } from 'src/db/schema';
import { AuthenticatedUser } from 'src/decorators/current-user.decorator';
import { LoginDto } from 'src/dto/login.dto';
import { RegisterDto } from 'src/dto/register.dto';

// Infer types directly from Drizzle schema
type UserSelect = typeof User.$inferSelect;

type SanitizedUser = Omit<UserSelect, 'password'>;

interface AuthResponse {
  user: SanitizedUser;
  token: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly authRepository: AuthRepository,
  ) {}

  async login(loginReq: LoginDto): Promise<AuthResponse> {
    const { email, password } = loginReq;

    const [user] = await db
      .select()
      .from(User)
      .where(eq(User.email, email))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
    const isPasswordValid: boolean = await bcrypt.compare(
      password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return {
      user: this.sanitize(user),
      token: this.generateToken(user),
    };
  }

  async register(registerUserDto: RegisterDto): Promise<AuthResponse> {
    const { email, password } = registerUserDto;

    // Check existing user
    const existingUser =
      await this.authRepository.hasUserExist(registerUserDto);

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Hash password
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
    const hashedPassword: string = await bcrypt.hash(password, 10);

    // Create user
    const [user] = await db
      .insert(User)
      .values({
        email,
        password: hashedPassword,
      })
      .returning();

    if (!user) {
      throw new InternalServerErrorException('User registration failed');
    }

    return {
      user: this.sanitize(user),
      token: this.generateToken(user),
    };
  }

  async validateUser(loginUserDto: LoginDto): Promise<AuthResponse> {
    const { email, password } = loginUserDto;

    const [user] = await db
      .select()
      .from(User)
      .where(eq(User.email, email))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
    const isPasswordValid: boolean = await bcrypt.compare(
      password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return {
      user: this.sanitize(user),
      token: this.generateToken(user),
    };
  }

  private sanitize(user: UserSelect): SanitizedUser {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, ...sanitizedUser } = user;
    return sanitizedUser;
  }

  private generateToken(user: UserSelect): string {
    const payload = {
      sub: user.id,
      email: user.email,
    };
    return this.jwtService.sign(payload);
  }

  async validateToken(token: string) {
    try {
      const payload = await this.jwtService.verifyAsync<AuthenticatedUser>(
        token,
        {
          secret: process.env.JWT_SECRET!,
        },
      );
      return {
        valid: true,
        userId: payload.sub,
        email: payload.email,
        error: '',
      };
    } catch {
      return {
        valid: false,
        userId: '',
        email: '',
        error: 'Invalid token or token has expired',
      };
    }
  }
}
