import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenEncryptionService } from './token-encryption.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, TokenEncryptionService],
  exports: [AuthService, TokenEncryptionService],
})
export class AuthModule {}
