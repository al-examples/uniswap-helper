import type { TransactionRequest } from 'ethers';
import { AbstractProvider, ethers } from 'ethers';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { Server } from 'http';
import { ETHERS_PROVIDER } from '@/types';
import { ApiErrorResponse, GetFromToAmountOutResponse } from '@/dto/response';
import MockedFn = jest.MockedFn;

const WETH_ADDRESS = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
const USDC_ADDRESS = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
// Uniswap real contract address for WETH/USDC pair
const PAIR_ADDRESS = '0xB4e16d0168e52d35CaCD2c6185b44281Ec28C9Dc';

const MOCK_DATA = {
  getPair: PAIR_ADDRESS,
  getReserves: [
    ethers.parseUnits('60000000', 6), // 60_000_000 USDC
    ethers.parseUnits('15000', 18), // 15_000 WETH
  ],
  token0: USDC_ADDRESS,
  token1: WETH_ADDRESS,
  decimals: (address: string) => {
    if (address.toLowerCase() === WETH_ADDRESS.toLowerCase()) return 18;
    if (address.toLowerCase() === USDC_ADDRESS.toLowerCase()) return 6;
    return 18;
  },
};

type CallOnly = Pick<AbstractProvider, 'call'>;
interface MockProvider {
  call: MockedFn<CallOnly['call']>;
}

describe('ReturnController (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let mockEthersProvider: MockProvider;

  beforeEach(async () => {
    jest.clearAllMocks();

    mockEthersProvider = {
      call: jest.fn().mockImplementation((tx: TransactionRequest) => {
        const signature = tx.data!.slice(0, 10);
        switch (signature) {
          case '0xe6a43905':
            return ethers.AbiCoder.defaultAbiCoder().encode(
              ['address'],
              [ethers.getAddress(MOCK_DATA.getPair)],
            );
          case '0x0902f1ac':
            return ethers.AbiCoder.defaultAbiCoder().encode(
              ['uint112', 'uint112', 'uint32'],
              [...MOCK_DATA.getReserves, 123456789],
            );
          case '0x0dfe1681':
            return ethers.AbiCoder.defaultAbiCoder().encode(
              ['address'],
              [MOCK_DATA.token0],
            );
          case '0x313ce567':
            const address = tx.to;
            return ethers.AbiCoder.defaultAbiCoder().encode(
              ['uint8'],
              [MOCK_DATA.decimals(address as string)],
            );
          default:
            throw new Error(`Unmocked ethers call: ${signature}`);
        }
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule.register()],
    })
      .overrideProvider(ETHERS_PROVIDER)
      .useValue(mockEthersProvider)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    server = app.getHttpServer() as Server;
  });

  afterEach(async () => {
    await app.close();
  });

  it('Should return 503 if blockchain unavailable', async () => {
    mockEthersProvider.call.mockRejectedValue(
      new Error('Blockchain unavailable'),
    );

    const amount = '0.15';
    const response = await request(server).get(
      `/return/${WETH_ADDRESS}/${USDC_ADDRESS}/${amount}`,
    );
    expect(response.status).toBe(503);

    const body = response.body as unknown as ApiErrorResponse;

    expect(body.message).toContain(
      'Uniswap handling is not available at the moment. Please try again later.',
    );
  });

  it('Should return 200 with amountOut', async () => {
    const amountIn = '0.15';

    const response = await request(server).get(
      `/return/${WETH_ADDRESS}/${USDC_ADDRESS}/${amountIn}`,
    );

    expect(response.status).toBe(200);

    const body = response.body as unknown as GetFromToAmountOutResponse;

    expect(body).toHaveProperty('amountOut');

    const reserveWETH = MOCK_DATA.getReserves[1];
    const reserveUSDC = MOCK_DATA.getReserves[0];
    const amountInBigInt = ethers.parseUnits(
      amountIn,
      MOCK_DATA.decimals(WETH_ADDRESS),
    );

    const amountInWithFee = amountInBigInt * 997n;
    const numerator = amountInWithFee * reserveUSDC;
    const denominator = reserveWETH * 1000n + amountInWithFee;
    const expectedAmountOutBigInt = numerator / denominator;
    const expectedAmountOut = ethers.formatUnits(
      expectedAmountOutBigInt,
      MOCK_DATA.decimals(USDC_ADDRESS),
    );

    expect(body.amountOut).toBe(expectedAmountOut);
  });

  it('Should returns 422 when pair does not exist', async () => {
    const base = mockEthersProvider.call.getMockImplementation() as (
      ...args: Parameters<CallOnly['call']>
    ) => ReturnType<CallOnly['call']>;

    const GET_PAIR = '0xe6a43905';

    mockEthersProvider.call.mockImplementation(
      async (tx: TransactionRequest) => {
        const sig = tx.data!.slice(0, 10);
        if (sig === GET_PAIR) {
          return ethers.AbiCoder.defaultAbiCoder().encode(
            ['address'],
            [ethers.ZeroAddress],
          );
        }
        return base(tx);
      },
    );

    const res = await request(server).get(
      `/return/${WETH_ADDRESS}/${USDC_ADDRESS}/0.15`,
    );

    expect(res.status).toBe(422);
    const body = res.body as unknown as ApiErrorResponse;
    expect(body.message).toContain(
      `Uniswap V2 pair not found for ${WETH_ADDRESS} and ${USDC_ADDRESS}`,
    );
  });

  it('Should uses cached ERC20 decimals', async () => {
    const amount = '0.15';

    const isDecimals = (args: unknown[]) => {
      const tx = args[0] as TransactionRequest;
      return typeof tx?.data === 'string' && tx.data.startsWith('0x313ce567');
    };

    // 1st request should request WETH, USDC decimals and save it to cache
    await request(server)
      .get(`/return/${WETH_ADDRESS}/${USDC_ADDRESS}/${amount}`)
      .expect(200);
    const firstDecimalsCalls =
      mockEthersProvider.call.mock.calls.filter(isDecimals).length;
    expect(firstDecimalsCalls).toBe(2);

    // 2nd request should use cache
    await request(server)
      .get(`/return/${WETH_ADDRESS}/${USDC_ADDRESS}/${amount}`)
      .expect(200);
    const secondDecimalsCalls =
      mockEthersProvider.call.mock.calls.filter(isDecimals).length;

    expect(secondDecimalsCalls).toBe(2);
  });

  it('Should supports native ETH via WETH wrapping', async () => {
    const ETH_ADDRESS = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
    const amountIn = '0.15';

    const resEth = await request(server).get(
      `/return/${ETH_ADDRESS}/${USDC_ADDRESS}/${amountIn}`,
    );
    expect(resEth.status).toBe(200);
    const bodyEth = resEth.body as unknown as GetFromToAmountOutResponse;

    const resWeth = await request(server).get(
      `/return/${WETH_ADDRESS}/${USDC_ADDRESS}/${amountIn}`,
    );
    expect(resWeth.status).toBe(200);
    const bodyWeth = resWeth.body as unknown as GetFromToAmountOutResponse;

    expect(bodyEth.amountOut).toBe(bodyWeth.amountOut);
  });

  it('Should accepts mixed-case wrong checksum and normalizes', async () => {
    const badCaseUSDC = '0xA0b86991c6218B36C1D19d4A2E9eb0Ce3606Eb48';
    const res = await request(server).get(
      `/return/${WETH_ADDRESS}/${badCaseUSDC}/0.15`,
    );
    expect(res.status).toBe(200);
  });

  it('Should returns 422 for non-hex address', async () => {
    const BAD = '0xZZe16d0168e52d35CaCD2c6185b44281Ec28C9Dc';
    const res = await request(server).get(`/return/${WETH_ADDRESS}/${BAD}/0.1`);
    expect(res.status).toBe(422);
  });

  it('Should accepts amount with comma and leading dot', async () => {
    await request(server)
      .get(`/return/${WETH_ADDRESS}/${USDC_ADDRESS}/0,25`)
      .expect(200);
    await request(server)
      .get(`/return/${WETH_ADDRESS}/${USDC_ADDRESS}/.5`)
      .expect(200);
  });

  it('Should returns 422 for invalid amount', async () => {
    await request(server)
      .get(`/return/${WETH_ADDRESS}/${USDC_ADDRESS}/1.2.3`)
      .expect(422);
  });
});
