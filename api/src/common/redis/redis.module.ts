import { Global, Module } from '@nestjs/common';
import { CacheInvalidationBus } from './cache-invalidation.bus';

/**
 * Global: qualquer módulo com cache em memória por réplica injeta o
 * `CacheInvalidationBus` para propagar invalidações entre réplicas.
 */
@Global()
@Module({
  providers: [CacheInvalidationBus],
  exports: [CacheInvalidationBus],
})
export class RedisModule {}
