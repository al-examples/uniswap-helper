# Ethereum Helper (NestJS + Ethers v6)

REST API to (1) estimate Uniswap V2 swap output and (2) fetch gas price.

Includes Swagger, caching, and e2e tests with precise Ethers provider mocks.

## Quick start

```bash
npm ci
cp .env.example .env

# set infura and alchemy vars in .env

# Dev (watch)
npm run dev

# or direct ts-node
npm start
```

Swagger: [http://localhost:3000/docs](http://localhost:3000/docs)

### Required env

```env
PORT=3000
GAS_PRICE_REFRESH_MS=30000
ALCHEMY_URL=https://eth-mainnet.g.alchemy.com/v2/<KEY>
INFURA_GAS_URL=https://gas.api.infura.io/
INFURA_API_KEY=<key>
INFURA_API_SECRET=<secret>
```

## Verify it works

```bash
# 1) Fetch gas price
curl http://localhost:3000/gasPrice
# -> { "price": "0x..." }

# 2) Estimate Uniswap V2 swap
curl "http://localhost:3000/return/0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48/0.25"
# -> { "amountOut": "..." }
```

* Addresses: any case accepted; normalized to EIP-55. Native ETH supported via
  `0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE`.
* Amount: decimal string; `,` allowed, `.5` allowed, `_` ignored.
* Errors: `422` invalid input or pair missing; `503` provider unavailable.

## Tests

```bash
npm test
```

Covers success, pair missing (422), provider down (503), decimals cache, ETH→WETH, permissive inputs.