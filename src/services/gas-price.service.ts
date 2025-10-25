import { Inject, Injectable } from '@nestjs/common';
import { Interval, SchedulerRegistry } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { firstValueFrom } from 'rxjs';
import { AppConfig, InjectAppConfig } from '@/config';
import {
  AlchemyGetBlockByNumberResponse,
  AlchemyMaxPriorityFeePerGasResponse,
  InfuraResponse,
} from '@/types/external';
import { ethers } from 'ethers';
import { L } from '@/utils';

const GAS_PRICE_CACHE_KEY = 'latest_gas_price';
const DEFAULT_REFRESH_MS = 30_000;

@Injectable()
export class GasPriceService {
  private readonly pollingTasks: [string, () => Promise<string>][];

  constructor(
    @InjectAppConfig() private readonly appConfig: AppConfig,
    private readonly httpService: HttpService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {
    this.pollingTasks = [
      ['alchemy', this.fetchGasPriceFromAlchemy.bind(this)],
      ['infura', this.fetchGasPriceFromInfura.bind(this)],
    ];
  }

  async onApplicationBootstrap() {
    if (process.env.NODE_ENV !== 'test') {
      await this.handleFetchGasPrice();
    }

    const ms =
      this.appConfig.schedule.gas_price_refresh_ms ?? DEFAULT_REFRESH_MS;
    if (ms === DEFAULT_REFRESH_MS) return;

    const name = 'gas-price';

    const reschedule = () => {
      let existing: ReturnType<typeof setInterval> | undefined;
      try {
        existing = this.schedulerRegistry.getInterval(name) as ReturnType<
          typeof setInterval
        >;
      } catch {
        existing = undefined;
      }

      if (!existing) {
        setTimeout(reschedule, 0);
        return;
      }

      clearInterval(existing);
      this.schedulerRegistry.deleteInterval(name);

      const ref: ReturnType<typeof setInterval> = setInterval(() => {
        void this.handleFetchGasPrice();
      }, ms);

      this.schedulerRegistry.addInterval(name, ref);
      L().info(`Gas price polling re-scheduled to ${ms} ms`);
    };

    reschedule();
  }

  @Interval('gas-price', DEFAULT_REFRESH_MS)
  async handleFetchGasPrice() {
    L().info('Fetching latest gas price...');

    let latestGasPrice: string | null = null;

    for (let [key, externalOracle] of this.pollingTasks) {
      try {
        latestGasPrice = await externalOracle();

        L().info(
          `Gas price successfully updated from '${key}': ${latestGasPrice}`,
        );
        break;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);

        L().error(
          `Oracle '${key}' failed: ${message}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    if (latestGasPrice === null) {
      L().error(`All oracles failed to provide gas price`);
      return;
    }

    await this.cacheManager.set(GAS_PRICE_CACHE_KEY, latestGasPrice, 30000);
    L().info(`Gas price successfully updated in cache.`);
  }

  async getLatestGasPrice(): Promise<string | undefined> {
    return this.cacheManager.get(GAS_PRICE_CACHE_KEY);
  }

  private async fetchGasPriceFromInfura(): Promise<string> {
    let infuraRequest = this.httpService.get<InfuraResponse>(
      `${this.appConfig.infura.gas_url}networks/1/suggestedGasFees`,
      {
        auth: {
          username: this.appConfig.infura.api_key,
          password: this.appConfig.infura.api_secret,
        },
      },
    );

    const response = await firstValueFrom(infuraRequest);

    const weiValueBigInt = ethers.parseUnits(
      response.data.medium.suggestedMaxFeePerGas,
      'gwei',
    );

    return ethers.toBeHex(weiValueBigInt);
  }

  private async fetchGasPriceFromAlchemy(): Promise<string> {
    const alchemyHeaders = {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    };

    const [maxPriorityFeePerGasResponse, getBlockByNumberResponse] =
      await Promise.all([
        firstValueFrom(
          this.httpService.post<AlchemyMaxPriorityFeePerGasResponse>(
            this.appConfig.alchemy.url,
            { jsonrpc: '2.0', method: 'eth_maxPriorityFeePerGas' },
            alchemyHeaders,
          ),
        ),
        firstValueFrom(
          this.httpService.post<AlchemyGetBlockByNumberResponse>(
            this.appConfig.alchemy.url,
            {
              jsonrpc: '2.0',
              method: 'eth_getBlockByNumber',
              params: ['latest', false],
            },
            alchemyHeaders,
          ),
        ),
      ]);

    const baseFeePerGas = BigInt(
      getBlockByNumberResponse.data.result.baseFeePerGas,
    );
    const maxPriorityFeePerGas = BigInt(
      maxPriorityFeePerGasResponse.data.result,
    );

    const totalFee = baseFeePerGas + maxPriorityFeePerGas;

    return ethers.toBeHex(totalFee);
  }
}
