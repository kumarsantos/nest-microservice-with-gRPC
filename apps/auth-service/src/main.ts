import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const isProd = process.env.NODE_ENV === 'production';

  const app = await NestFactory.create(AppModule, {
    logger: isProd
      ? ['error', 'warn', 'log']
      : ['error', 'warn', 'log', 'debug', 'verbose'],
  });

  // 1. Connect gRPC Microservice
  const grpcUrl =
    process.env.GRPC_URL ?? `0.0.0.0:${process.env.GRPC_PORT ?? 5001}`;

  app.connectMicroservice<MicroserviceOptions>(
    {
      transport: Transport.GRPC,
      options: {
        package: 'auth', // should match the package name in your .proto file
        protoPath: join(
          __dirname,
          '../../../../libs/shared/src/proto/auth.proto',
        ), // path to your .proto file in libs/shared
        url: grpcUrl, // port and host for the gRPC server not for the public API
        // keepalive: {
        //   keepaliveTimeMs: 30_000,
        //   keepaliveTimeoutMs: 10_000,
        //   keepalivePermitWithoutCalls: 1,
        // },
        // loader: {
        //   keepCase: false,
        //   longs: String,
        //   enums: String,
        //   defaults: true,
        //   oneofs: true,
        // },
      },
    },
    // { inheritAppConfig: true }, // Shares global pipes, filters, and interceptors with gRPC
  );

  // 2. Global Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // 3. Global Prefix
  app.setGlobalPrefix('api'); // Optional: Set a global prefix for all routes, e.g., /api

  // 4. HTTP Security & CORS (if serving HTTP traffic)
  // app.enableCors({
  //   origin: process.env.CORS_ORIGINS?.split(',') ?? false,
  //   credentials: true,
  // });

  // 5. Graceful Shutdown (essential for Docker / Kubernetes)
  // app.enableShutdownHooks();

  // 6. Start all microservices first, then HTTP server
  await app.startAllMicroservices();
  const httpPort = Number(process.env.PORT ?? 3000);
  await app.listen(httpPort, '0.0.0.0');

  logger.log(`HTTP server running on 0.0.0.0:${httpPort}`);
  logger.log(`gRPC microservice running on ${grpcUrl}`);
}

bootstrap().catch((err) => {
  new Logger('Bootstrap').error('Failed to start application', err);
  process.exit(1);
});
