import { configSchema } from './types';
import { ConfigType, registerAs } from '@nestjs/config';
import { Inject } from '@nestjs/common';

export const Configuration = registerAs('app', () => {
  const validatedEnv = configSchema.parse(process.env);

  return {
    port: validatedEnv.PORT,
    schedule: { gas_price_refresh_ms: validatedEnv.GAS_PRICE_REFRESH_MS },
    infura: {
      gas_url: validatedEnv.INFURA_GAS_URL,
      api_key: validatedEnv.INFURA_API_KEY,
      api_secret: validatedEnv.INFURA_API_SECRET,
    },
    alchemy: {
      url: validatedEnv.ALCHEMY_URL,
    },
    uniswap: {
      factory_address: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f',
    },
  };
});

export type AppConfig = ConfigType<typeof Configuration>;
export const InjectAppConfig = () => Inject(Configuration.KEY);
