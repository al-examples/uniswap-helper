import { Expose } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class ApiErrorResponse {
  @Expose()
  @ApiProperty({ description: 'The HTTP status code.', example: 503 })
  statusCode!: number;

  @Expose()
  @ApiProperty({
    description: 'A human-readable message providing details about the error.',
    example: 'Service Unavailable. Please try again later.',
  })
  message!: string | string[];

  @Expose()
  @ApiProperty({ description: 'The timestamp of when the error occurred.' })
  timestamp!: string;

  @Expose()
  @ApiProperty({
    description: 'The path of the request that generated the error.',
    example: '/return/0x.../0x.../1',
  })
  path!: string;

  @Expose()
  @ApiProperty({
    description: 'The unique ID of the request for tracing purposes.',
    example: 'a1b2c3d4-e5f6-7890-1234-567890abcdef',
  })
  requestId?: string;
}