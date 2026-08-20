import { SetMetadata, applyDecorators } from '@nestjs/common';
import { Public } from './public.decorator';

export const SERVICE_ONLY_KEY = 'serviceOnly';

/**
 * Rota de máquina-a-máquina: exige a credencial de serviço, nunca sessão de
 * usuário.
 *
 * Marca a rota como `@Public()` para que o guard de JWT não peça um token de
 * usuário — quem autoriza é o `ServiceTokenGuard`, e sem a credencial correta
 * a rota responde 401. Um token de serviço **não** vale em rota de admin: ele
 * não é um JWT e não passa pelo guard de papéis.
 */
export const ServiceOnly = () =>
  applyDecorators(SetMetadata(SERVICE_ONLY_KEY, true), Public());
