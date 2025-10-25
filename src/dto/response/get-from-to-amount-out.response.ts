import { Exclude, Expose } from 'class-transformer';
import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

@Exclude()
export class GetFromToAmountOutResponse {
  @Expose()
  @IsString()
  @ApiProperty({
    description:
      'The estimated output amount of the destination token, in human-readable format.',
    example: '4093.608971',
  })
  amountOut!: string;
}
