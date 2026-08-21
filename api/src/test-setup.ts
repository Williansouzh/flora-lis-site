/**
 * Ajustes globais dos testes que sobem MongoDB em memória.
 *
 * O `mongodb-memory-server` desiste de subir a instância em 10s por padrão.
 * Numa máquina ocupada (build de container em paralelo, suíte completa), o
 * boot passa disso e a suíte falha com "Instance failed to start" — um falso
 * negativo que não diz nada sobre o produto. O teto aqui é generoso de
 * propósito: um teste lento é irritante, um teste que falha sozinho custa uma
 * investigação inteira.
 */
process.env.MONGOMS_LAUNCH_TIMEOUT ??= '60000';
