import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { sql } from 'drizzle-orm/sql/sql';
import { db } from './db';

@Module({
  imports: [AuthModule],
  controllers: [],
  providers: [],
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
