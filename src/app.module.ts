import { DynamicModule, MiddlewareConsumer, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { HttpModule } from '@nestjs/axios';

import * as controllers from '@/controllers';
import * as services from '@/services';
import { LoggingInterceptor } from '@/interceptors';
import { AppConfig, Configuration } from '@/config';
import { RequestContextMiddleware } from '@/middleware/request-context.middleware';
import { HttpExceptionFilter } from '@/filters';
import { ETHERS_PROVIDER } from '@/types';
import { ethers } from 'ethers';

@Module({})
export class AppModule {
  static register(): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [Configuration],
        }),
        ScheduleModule.forRoot(),
        CacheModule.register({ isGlobal: true }),
        HttpModule,
      ],
      providers: [
        {
          provide: APP_INTERCEPTOR,
          useClass: LoggingInterceptor,
        },
        {
          provide: APP_FILTER,
          useClass: HttpExceptionFilter,
        },
        // Ethers JsonRpc provider added as NestJS provider for E2E testing
        {
          provide: ETHERS_PROVIDER,
          useFactory: (appConfig: AppConfig) => {
            return new ethers.JsonRpcProvider(appConfig.alchemy.url);
          },
          inject: [Configuration.KEY],
        },
        ...Object.values(services),
      ],
      controllers: Object.values(controllers),
    };
  }

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
