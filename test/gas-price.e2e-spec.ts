import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { GasPriceService } from '@/services';
import { Server } from 'http';

const MOCK_ALCHEMY_RESPONSE = {
  maxPriorityFeePerGas: { data: { result: '0x59682f00' } }, // 1.5 Gwei
  block: { data: { result: { baseFeePerGas: '0x5734e6426' } } }, // 23.4 Gwei
};

const MOCK_INFURA_RESPONSE = {
  data: {
    medium: { suggestedMaxFeePerGas: '25.5' }, // 25.5 Gwei
  },
};

const mockHttpService = {
  post: jest.fn(),
  get: jest.fn(),
};

describe('GasPriceController (e2e)', () => {
  let app: INestApplication;
  let server: Server;

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule.register()],
    })
      .overrideProvider(HttpService)
      .useValue(mockHttpService)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    server = app.getHttpServer() as Server;
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /gasPrice should return 503 if cache is empty', async () => {
    const response = await request(server).get('/gasPrice');
    expect(response.status).toBe(503);
  });

  it('GET /gasPrice should return 200 with price from Alchemy (primary source)', async () => {
    mockHttpService.post
      .mockReturnValueOnce(of(MOCK_ALCHEMY_RESPONSE.maxPriorityFeePerGas))
      .mockReturnValueOnce(of(MOCK_ALCHEMY_RESPONSE.block));

    const gasPriceService = app.get(GasPriceService);
    await gasPriceService.handleFetchGasPrice();

    // 0x59682f00 + 0x5734e6426
    const expectedHex = '0x05ccb69326';

    const response = await request(server).get('/gasPrice');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ price: expectedHex });
    expect(mockHttpService.post).toHaveBeenCalledTimes(2);
    expect(mockHttpService.get).toHaveBeenCalledTimes(0);
  });

  it('GET /gasPrice should return 200 with price from Infura (fallback source) if Alchemy fails', async () => {
    mockHttpService.post.mockReturnValue(
      throwError(() => new Error('Alchemy is down')),
    );
    mockHttpService.get.mockReturnValue(of(MOCK_INFURA_RESPONSE));

    const gasPriceService = app.get(GasPriceService);
    await gasPriceService.handleFetchGasPrice();

    const expectedHexFromInfura = '0x05efeb1f00';

    const response = await request(server).get('/gasPrice');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ price: expectedHexFromInfura });

    // Both sources called (2 POST from Alchemy and 1 from Infura)
    expect(mockHttpService.post).toHaveBeenCalledTimes(2);
    expect(mockHttpService.get).toHaveBeenCalledTimes(1);
  });
});
