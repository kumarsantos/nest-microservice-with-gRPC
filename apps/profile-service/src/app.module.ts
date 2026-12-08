import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { AuthClient } from './clients/auth.client';
import { db } from './db';
import { sql } from 'drizzle-orm/sql/sql';
import { ProfileModule } from './profile/profile.module';

@Module({
  imports: [ProfileModule],
  controllers: [],
  providers: [AuthClient],
})
export class AppModule implements OnModuleInit {
  private readonly logger = new Logger('Database');
  async onModuleInit() {
    try {
      await db.execute(sql`SELECT 1`);
      this.logger.log('✅ Neon DB connected successfully');
    } catch (error) {
      this.logger.error('❌ Failed to connect to Neon DB', error);
      throw error;
    }
  }
}
