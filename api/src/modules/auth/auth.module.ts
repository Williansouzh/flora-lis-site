import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module';
import { CustomersModule } from '../customers/customers.module';
import { Otp, OtpSchema } from './schemas/otp.schema';
import {
  PasswordReset,
  PasswordResetSchema,
} from './schemas/password-reset.schema';
import {
  AuthAttempt,
  AuthAttemptSchema,
} from './schemas/auth-attempt.schema';
import { AuthAttemptService } from './auth-attempt.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import {
  ImpersonationGrant,
  ImpersonationGrantSchema,
} from './schemas/impersonation-grant.schema';
import {
  AppPairingGrant,
  AppPairingGrantSchema,
} from './schemas/app-pairing-grant.schema';

@Module({
  imports: [
    UsersModule,
    CustomersModule,
    PassportModule,
    MongooseModule.forFeature([
      { name: Otp.name, schema: OtpSchema },
      { name: PasswordReset.name, schema: PasswordResetSchema },
      { name: AuthAttempt.name, schema: AuthAttemptSchema },
      { name: ImpersonationGrant.name, schema: ImpersonationGrantSchema },
      { name: AppPairingGrant.name, schema: AppPairingGrantSchema },
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('authSecret'),
        signOptions: { algorithm: 'HS256' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthAttemptService, JwtStrategy],
  exports: [JwtModule, AuthService],
})
export class AuthModule {}
