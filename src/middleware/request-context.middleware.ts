import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { asyncStorage, Logger } from '@/utils';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const requestId = randomUUID();
    const storage = {
      logger: Logger.create({ requestId }),
      requestId,
      request: req,
    };

    res.setHeader('X-Request-ID', requestId);

    asyncStorage.run(storage, () => {
      next();
    });
  }
}
