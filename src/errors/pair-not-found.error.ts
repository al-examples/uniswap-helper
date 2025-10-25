export class PairNotFoundError extends Error {
  constructor(tokenA: string, tokenB: string) {
    super(`Uniswap V2 pair not found for ${tokenA} and ${tokenB}`);

    this.name = 'PairNotFoundError';
  }
}
