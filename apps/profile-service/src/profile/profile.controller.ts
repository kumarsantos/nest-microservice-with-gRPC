import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
  type GrpcAuthenticatedUser,
  GrpcAuthGuard,
} from 'src/auth/guards/grpc-auth.guard';
import { ProfileService } from './profile.service';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Controller('profile')
@UseGuards(GrpcAuthGuard)
export class ProfileController {
  constructor(private profileService: ProfileService) {}

  @Get('my-profile')
  async getProfile(@CurrentUser() user: GrpcAuthenticatedUser) {
    return this.profileService.getProfile(user.userId);
  }

  @Patch('my-profile')
  async updateProfile(
    @CurrentUser() user: GrpcAuthenticatedUser,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.profileService.updateProfile(user.userId, updateProfileDto);
  }
}
