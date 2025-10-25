import {
  Controller,
  Get,
  ServiceUnavailableException,
  UseInterceptors,
} from '@nestjs/common';
import { GasPriceService } from '@/services';
import { GetGasPriceResponse } from '@/dto/response';
import { ApiResponseInterceptor } from '@/interceptors';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ApiErrorResponse } from '@/dto/response/api-error.response';

@Controller({ path: 'gasPrice' })
export class GasPriceController {
  constructor(private gasPriceService: GasPriceService) {}

  @Get('/')
  @UseInterceptors(new ApiResponseInterceptor(GetGasPriceResponse))
  @ApiOperation({ summary: 'Get latest gas price' })
  @ApiResponse({
    status: 200,
    description: 'Successfully retrieved gas price',
    type: GetGasPriceResponse,
  })
  @ApiResponse({
    status: 503,
    description:
      'Service Unavailable. Gas price is not available at the moment.',
    type: ApiErrorResponse,
  })
  async getGasPrice(): Promise<GetGasPriceResponse> {
    const price = await this.gasPriceService.getLatestGasPrice();

    if (!price) {
      throw new ServiceUnavailableException(
        'Gas price is not available at the moment. Please try again later.',
      );
    }

    return { price };
  }
}
