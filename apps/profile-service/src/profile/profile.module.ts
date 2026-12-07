import { Module } from '@nestjs/common';
import { ProfileController } from './profile.controller';
import { AuthClient } from 'src/clients/auth.client';
import { ProfileService } from './profile.service';

@Module({
  imports: [],
  controllers: [ProfileController],
  providers: [AuthClient, ProfileService],
})
export class ProfileModule {}
