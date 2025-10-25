import { Inject, Injectable } from '@nestjs/common';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { BaseContractMethod, ethers, InterfaceAbi } from 'ethers';
import UNISWAP_V2_FACTORY_ABI from '@/abi/uniswap-v2-factory-abi.json';
import UNISWAP_V2_PAIR_ABI from '@/abi/uniswap-v2-pair-abi.json';
import ERC20_ABI from '@/abi/erc20-abi.json';
import { L } from '@/utils';
import { ETHERS_PROVIDER } from '@/types';
import { PairNotFoundError } from '@/errors';

const UNISWAP_V2_FACTORY_ADDRESS = '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f';
// Native Ethereum token is "null" address
const ETH_ADDRESS = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
// Wrapped Ethereum address - Uniswap uses it pool for swapping native ETH token
const WETH_ADDRESS = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';

// Uniswap pool commission is 0.3% – so you will get 99.7% of money
const FEE_NUMERATOR = 997n;
const FEE_DENOMINATOR = 1000n;

interface UniswapFactoryContract {
  getPair: BaseContractMethod<[string, string], string, string>;
}

interface PairContract {
  getReserves: BaseContractMethod<
    [],
    [bigint, bigint, number],
    [bigint, bigint, number]
  >;
  token0: BaseContractMethod<[], string, string>;
  token1: BaseContractMethod<[], string, string>;
}

interface ERC20TokenContract {
  decimals: BaseContractMethod<[], number, number>;
}

@Injectable()
export class UniswapV2Service {
  private readonly factoryContract: UniswapFactoryContract;

  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(ETHERS_PROVIDER) private readonly provider: ethers.JsonRpcProvider,
  ) {
    this.factoryContract = new ethers.Contract(
      UNISWAP_V2_FACTORY_ADDRESS,
      UNISWAP_V2_FACTORY_ABI as InterfaceAbi,
      this.provider,
    ) as ethers.Contract & UniswapFactoryContract;
  }

  public async getAmountOutFromTokenSwap(
    fromTokenAddress: string,
    toTokenAddress: string,
    amountIn: string,
  ): Promise<string> {
    const sourceToken =
      fromTokenAddress.toLowerCase() === ETH_ADDRESS.toLowerCase()
        ? WETH_ADDRESS
        : fromTokenAddress;

    const destToken =
      toTokenAddress.toLowerCase() === ETH_ADDRESS.toLowerCase()
        ? WETH_ADDRESS
        : toTokenAddress;

    const pairAddress = await this.findPairAddress(sourceToken, destToken);

    const pairContract = new ethers.Contract(
      pairAddress,
      UNISWAP_V2_PAIR_ABI as InterfaceAbi,
      this.provider,
    ) as ethers.Contract & PairContract;

    const [reserves, token0, fromTokenDecimals, toTokenDecimals] =
      await Promise.all([
        pairContract.getReserves(),
        pairContract.token0(),
        this.getTokenDecimals(sourceToken),
        this.getTokenDecimals(destToken),
      ]);

    const [reserveIn, reserveOut] =
      sourceToken.toLowerCase() === token0.toLowerCase()
        ? [reserves[0], reserves[1]]
        : [reserves[1], reserves[0]];

    const amountInBigInt = ethers.parseUnits(amountIn, fromTokenDecimals);

    // Uniswap commission is 0.3%, but we cant just use amountIn * 99.7
    // instead of it we will do (amountIn * 997) / 1000
    const amountInWithFee = amountInBigInt * FEE_NUMERATOR;
    const numerator = amountInWithFee * reserveOut;
    const denominator = reserveIn * FEE_DENOMINATOR + amountInWithFee;
    const amountOutBigInt = numerator / denominator;

    return ethers.formatUnits(amountOutBigInt, toTokenDecimals);
  }

  private async findPairAddress(
    tokenA: string,
    tokenB: string,
  ): Promise<string> {
    try {
      const pairAddress = await this.factoryContract.getPair(tokenA, tokenB);

      if (pairAddress === ethers.ZeroAddress) {
        L().warning(
          `Liquidity pool for tokens ${tokenA} -> ${tokenB} pair does not exist.`,
        );

        throw new PairNotFoundError(tokenA, tokenB);
      }

      return pairAddress;
    } catch (error) {
      if (error instanceof PairNotFoundError) throw error;

      L().error(
        'Could not fetch pair from Uniswap V2 Factory',
        error,
        tokenA,
        tokenB,
      );

      throw new Error('Could not fetch pair from Uniswap V2 Factory');
    }
  }

  private async getTokenDecimals(tokenAddress: string) {
    const cacheKey = `decimals_${tokenAddress}`;
    const cachedDecimals = await this.cacheManager.get<number>(cacheKey);

    if (cachedDecimals) {
      return cachedDecimals;
    }

    try {
      const tokenContract = new ethers.Contract(
        tokenAddress,
        ERC20_ABI as InterfaceAbi,
        this.provider,
      ) as ethers.Contract & ERC20TokenContract;

      const decimals = await tokenContract.decimals();

      await this.cacheManager.set(cacheKey, Number(decimals));

      return decimals;
    } catch (error) {
      L().error(`Failed to fetch decimals for token ${tokenAddress}`, error);
      throw new Error(`Could not fetch decimals for token ${tokenAddress}`);
    }
  }
}
