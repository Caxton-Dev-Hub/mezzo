import type { Response } from 'express';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { DomainError } from '../errors/domain-error';

interface ErrorResponseBody {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

const POSTGRES_INVALID_TEXT_REPRESENTATION = '22P02';

function isMalformedInput(exception: unknown): boolean {
  return (
    exception instanceof QueryFailedError &&
    (exception.driverError as { code?: string }).code === POSTGRES_INVALID_TEXT_REPRESENTATION
  );
}

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toResponseBody(exception);
    response.status(body.statusCode).json(body);
  }

  private toResponseBody(exception: unknown): ErrorResponseBody {
    if (exception instanceof DomainError) {
      this.logger.warn(
        `${exception.code} (${exception.statusCode}): ${exception.message}` +
          (exception.details ? ` ${JSON.stringify(exception.details)}` : ''),
      );

      return {
        statusCode: exception.statusCode,
        code: exception.code,
        message: exception.message,
        ...(exception.details ? { details: exception.details } : {}),
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const message =
        typeof payload === 'string'
          ? payload
          : ((payload as { message?: string | string[] }).message ?? exception.message);

      return {
        statusCode: status,
        code: HttpStatus[status] ?? 'HTTP_EXCEPTION',
        message: Array.isArray(message) ? message.join(', ') : message,
      };
    }

    if (isMalformedInput(exception)) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'BAD_REQUEST',
        message: 'A value in the request is not in the expected format',
      };
    }

    this.logger.error(exception instanceof Error ? exception.stack : exception);

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    };
  }
}
