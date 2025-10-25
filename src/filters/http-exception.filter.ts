import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiErrorResponse } from '@/dto/response';
import { getAsyncStorage } from '@/utils';

const isErrorPayload = (
  value: unknown,
): value is { message: string | string[] } => {
  return typeof value === 'object' && value !== null && 'message' in value;
};

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();

    const storage = getAsyncStorage();
    const requestId = storage?.requestId;

    const exceptionResponse = exception.getResponse();

    let message: string | string[];

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (isErrorPayload(exceptionResponse)) {
      message = exceptionResponse.message;
    } else {
      message = 'An internal server error occurred';
    }

    const errorPayload = {
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId,
    };

    const errorResponseInstance = new ApiErrorResponse();
    Object.assign(errorResponseInstance, errorPayload);

    response.status(status).json(errorResponseInstance);
  }
}
