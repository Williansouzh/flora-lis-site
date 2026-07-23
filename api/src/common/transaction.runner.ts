import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ClientSession, Connection } from 'mongoose';

/**
 * Executa um bloco dentro de uma transação do MongoDB.
 *
 * Transação multi-documento exige replica set. Em produção o compose sobe o
 * mongo com `--replSet rs0` justamente por isso; mas um mongo standalone (dev
 * antigo, ou uma instância de teste) continua sendo um alvo legítimo fora de
 * produção. Em produção, porém, executar checkout/cancelamento parcialmente é
 * pior do que recusar temporariamente a operação: o método falha fechado.
 *
 * A capacidade é sondada uma única vez e memorizada: `hello.setName` só existe
 * quando o nó pertence a um replica set.
 */
@Injectable()
export class TransactionRunner {
  private readonly logger = new Logger(TransactionRunner.name);
  private supported?: boolean;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  /** `true` quando o deployment suporta transações (replica set / sharded). */
  async isSupported(): Promise<boolean> {
    if (this.supported !== undefined) return this.supported;
    try {
      const info = await this.connection.db
        ?.admin()
        .command({ hello: 1 } as Record<string, unknown>);
      this.supported = Boolean(
        (info as { setName?: string; msg?: string } | undefined)?.setName ||
          (info as { msg?: string } | undefined)?.msg === 'isdbgrid',
      );
    } catch (err) {
      this.logger.warn(
        `Não foi possível sondar suporte a transações: ${(err as Error).message}`,
      );
      this.supported = false;
    }

    if (!this.supported) {
      this.logger.warn(
        'MongoDB sem replica set — o checkout roda SEM transação (rollback ' +
          'best-effort). Suba o mongo com --replSet rs0 para atomicidade real.',
      );
    }
    return this.supported;
  }

  /**
   * Roda `fn` numa transação quando possível. O callback recebe a sessão (ou
   * `undefined`) e DEVE repassá-la a toda escrita — uma escrita sem sessão não
   * participa da transação e não é desfeita no abort.
   */
  async run<T>(fn: (session?: ClientSession) => Promise<T>): Promise<T> {
    if (!(await this.isSupported())) {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException(
          'Operação transacional indisponível. Tente novamente em instantes.',
        );
      }
      return fn(undefined);
    }

    const session = await this.connection.startSession();
    try {
      let result!: T;
      // `withTransaction` já trata retry de TransientTransactionError e
      // UnknownTransactionCommitResult — os dois casos em que o Mongo pede
      // que o cliente tente de novo.
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }
}
