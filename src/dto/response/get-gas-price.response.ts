import { Exclude, Expose } from 'class-transformer';
import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

@Exclude()
export class GetGasPriceResponse {
  @Expose()
  @IsString()
  @ApiProperty({
    description:
      'The recommended gas price in Wei, represented as a hexadecimal string.',
    example: '0x9df58b000',
  })
  price!: string;
}
