import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { db } from 'src/db';
import { Profile } from 'src/db/schema';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  async getProfile(userId: string) {
    const [profile] = await db
      .select()
      .from(Profile)
      .where(eq(Profile.userId, userId));
    if (!profile) {
      const [createdProfile] = await db
        .insert(Profile)
        .values({ userId, email: '' })
        .returning();
      return createdProfile;
    }
    return profile;
  }

  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    const [profile] = await db
      .select()
      .from(Profile)
      .where(eq(Profile.userId, userId));

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    const [updatedProfile] = await db
      .update(Profile)
      .set(updateProfileDto)
      .where(eq(Profile.userId, userId))
      .returning();
    return updatedProfile;
  }
}
