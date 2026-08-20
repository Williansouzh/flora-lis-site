import { SetMetadata } from '@nestjs/common';
import type { Capability } from '../access/capabilities';

export const CAPABILITY_KEY = 'requiredCapability';

/**
 * Exige uma capability na rota. Convive com `@Roles`: o papel continua
 * limitando quem chega, e a capability decide o que aquela pessoa pode fazer.
 */
export const RequireCapability = (capability: Capability) =>
  SetMetadata(CAPABILITY_KEY, capability);
