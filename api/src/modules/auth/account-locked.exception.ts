import { HttpException, HttpStatus } from '@nestjs/common';

export class AccountLockedException extends HttpException {
  constructor(public readonly retryAfterSeconds: number) {
    super(
      'Muitas tentativas de autenticação. Tente novamente mais tarde.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
