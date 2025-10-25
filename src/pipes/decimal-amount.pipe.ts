import {
  ArgumentMetadata,
  Injectable,
  PipeTransform,
  UnprocessableEntityException,
} from '@nestjs/common';

@Injectable()
export class DecimalAmountPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    const field = metadata.data ?? 'amount';

    let v = value.trim().replace(',', '.').replace(/_/g, '');

    if (/^\.\d+$/.test(v)) v = `0${v}`;

    if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(v)) {
      throw new UnprocessableEntityException(
        `Invalid decimal amount for parameter "${field}": ${value}`,
      );
    }
    return v;
  }
}
