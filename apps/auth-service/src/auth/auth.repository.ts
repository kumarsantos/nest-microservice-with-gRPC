import { ConflictException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { db } from 'src/db';
import { User } from 'src/db/schema';
import { AuthenticatedUser } from 'src/decorators/current-user.decorator';
import { RegisterDto } from 'src/dto/register.dto';

@Injectable()
export class AuthRepository {
  async hasUserExist(registerUserDto: RegisterDto): Promise<boolean> {
    const { email } = registerUserDto;

    const [existingUser] = await db
      .select()
      .from(User)
      .where(eq(User.email, email))
      .limit(1);

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    return false;
  }

  async isValidUser(email: string): Promise<AuthenticatedUser | null> {
    const [existingUser] = await db
      .select()
      .from(User)
      .where(eq(User.email, email))
      .limit(1);

    if (!existingUser) {
      return null;
    }

    return {
      sub: existingUser.id,
      email: existingUser.email,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60, // Token valid for 1 hour
    };
  }
}
