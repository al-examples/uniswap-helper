export const CONFIG_TOKEN = 'CONFIG';
import { z } from 'zod';

export const configSchema = z.object({
  PORT: z.coerce.number().default(3000),
  INFURA_GAS_URL: z.url(),
  INFURA_API_KEY: z.string().min(1),
  INFURA_API_SECRET: z.string().min(1),
  ALCHEMY_URL: z.url(),
  GAS_PRICE_REFRESH_MS: z.coerce.number().default(30_000),
});

export interface Config {
  port: number;
  infura: {
    gas_url: string;
    api_key: string;
    api_secret: string;
  };
  alchemy: {
    url: string;
  };
}
