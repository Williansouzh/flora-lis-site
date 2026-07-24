import { Controller, Get, Res } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Connection } from 'mongoose';
import { Public } from 'src/common/decorators/public.decorator';

@ApiTags('health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get('live')
  @Public()
  @ApiOperation({ summary: 'Liveness: confirma que o processo da API responde.' })
  live() {
    return this.baseSnapshot({
      status: 'ok',
      db: this.connection.readyState === 1 ? 'up' : 'down',
    });
  }

  @Get('ready')
  @Public()
  @ApiOperation({
    summary: 'Readiness: confirma que a API consegue consultar o MongoDB.',
  })
  async ready(@Res({ passthrough: true }) response: Response) {
    return this.readinessSnapshot(response);
  }

  @Get()
  @Public()
  @ApiOperation({
    summary: 'Alias compatível do readiness da API e do MongoDB.',
  })
  async check(@Res({ passthrough: true }) response: Response) {
    return this.readinessSnapshot(response);
  }

  private async readinessSnapshot(response: Response) {
    const dbConnected = await this.databaseIsReady();
    if (!dbConnected) response.status(503);

    return this.baseSnapshot({
      status: dbConnected ? 'ok' : 'not_ready',
      db: dbConnected ? 'up' : 'down',
    });
  }

  private baseSnapshot(state: { status: string; db: string }) {
    return {
      ...state,
      checks: {
        process: 'up',
        database: state.db,
      },
      version: process.env.GIT_SHA ?? 'dev',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  private async databaseIsReady(): Promise<boolean> {
    if (this.connection.readyState !== 1 || !this.connection.db) return false;

    try {
      await this.connection.db.command({ ping: 1 }, { timeoutMS: 1_000 });
      return true;
    } catch {
      return false;
    }
  }
}
