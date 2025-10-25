import {
  Controller,
  Get,
  Param,
  ServiceUnavailableException,
  UnprocessableEntityException,
  UseInterceptors,
} from '@nestjs/common';
import { UniswapV2Service } from '@/services';
import { GetFromToAmountOutResponse } from '@/dto/response';
import { ApiResponseInterceptor } from '@/interceptors';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { ApiErrorResponse } from '@/dto/response/api-error.response';
import { PairNotFoundError } from '@/errors';
import { EthAddressPipe } from '@/pipes/eth-address.pipe';
import { DecimalAmountPipe } from '@/pipes';

@Controller({ path: 'return' })
export class ReturnController {
  constructor(private uniswapV2Service: UniswapV2Service) {}

  @Get(':fromTokenAddress/:toTokenAddress/:amountIn')
  @UseInterceptors(new ApiResponseInterceptor(GetFromToAmountOutResponse))
  @ApiOperation({
    summary: 'Get an estimated output amount for a token swap on Uniswap V2',
    description:
      'Calculates the expected amount of `toToken` you will receive for a given `amountIn` of `fromToken`. This calculation is performed off-chain based on the current pool reserves.',
  })
  @ApiParam({
    name: 'fromTokenAddress',
    type: 'string',
    description:
      'The address of the ERC20 token you are selling. Use `0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE` for native ETH.',
    example: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', // WETH
  })
  @ApiParam({
    name: 'toTokenAddress',
    type: 'string',
    description: 'The address of the ERC20 token you are buying.',
    example: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC
  })
  @ApiParam({
    name: 'amountIn',
    type: 'string',
    description:
      'The human-readable amount of the `fromToken` to sell (e.g., "1.5" for 1.5 ETH). DO NOT use Wei.',
    example: '1',
  })
  @ApiResponse({
    status: 200,
    description: 'Successfully calculated the output amount.',
    type: GetFromToAmountOutResponse,
  })
  @ApiResponse({
    status: 422,
    description:
      'Unprocessable Entity — invalid input or liquidity pair not found.',
    type: ApiErrorResponse,
  })
  @ApiResponse({
    status: 503,
    description: 'Service Unavailable. The calculation could not be performed.',
    type: ApiErrorResponse,
  })
  async getFromToAmountOut(
    @Param('fromTokenAddress', new EthAddressPipe())
    fromTokenAddress: string,
    @Param('toTokenAddress', new EthAddressPipe())
    toTokenAddress: string,
    @Param('amountIn', new DecimalAmountPipe()) amountIn: string,
  ): Promise<GetFromToAmountOutResponse> {
    try {
      const amountOut = await this.uniswapV2Service.getAmountOutFromTokenSwap(
        fromTokenAddress,
        toTokenAddress,
        amountIn,
      );
      return { amountOut };
    } catch (e) {
      if (e instanceof PairNotFoundError) {
        throw new UnprocessableEntityException(e.message);
      }

      throw new ServiceUnavailableException(
        'Uniswap handling is not available at the moment. Please try again later.',
      );
    }
  }
}
