import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';
import { Public } from 'src/common/decorators/public.decorator';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Status da API e da conexão com o MongoDB.' })
  check() {
    // readyState: 1 = conectado.
    const dbConnected = this.connection.readyState === 1;
    return {
      status: dbConnected ? 'ok' : 'degraded',
      db: dbConnected ? 'up' : 'down',
      // Commit que gerou esta imagem. É o que permite conferir se o deploy
      // realmente aplicou a versão esperada, sem entrar no servidor.
      version: process.env.GIT_SHA ?? 'dev',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }
}
