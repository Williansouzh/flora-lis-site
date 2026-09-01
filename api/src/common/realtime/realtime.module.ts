import { Global, Module } from '@nestjs/common';
import { AuthModule } from 'src/modules/auth/auth.module';
import { RealtimeService } from './realtime.service';

@Global()
@Module({ imports: [AuthModule], providers: [RealtimeService], exports: [RealtimeService] })
export class RealtimeModule {}
