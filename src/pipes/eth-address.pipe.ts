import {
  ArgumentMetadata,
  Injectable,
  PipeTransform,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ethers } from 'ethers';

@Injectable()
export class EthAddressPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    const field = metadata.data ?? 'address';
    const raw = value.trim();

    if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) {
      throw new UnprocessableEntityException(
        `Invalid address for parameter "${field}": ${value}`,
      );
    }

    return ethers.getAddress(raw.toLowerCase());
  }
}
