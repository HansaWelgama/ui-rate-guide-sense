import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') || 'CHANGE_ME_SECRET',
    });
  }

  async validate(payload: any) {
    this.logger.log('🔐 Token validation started');
    this.logger.log(`User ID: ${payload.sub}, Token iat: ${payload.iat}`);
    
    const user = await this.usersService.findById(payload.sub);
    
    if (!user) {
      this.logger.warn('❌ User not found');
      throw new UnauthorizedException('User no longer exists');
    }

    this.logger.log(`✅ User found: ${user.email}`);
    this.logger.log(`passwordChangedAt: ${user.passwordChangedAt}`);

    if (user.passwordChangedAt) {
      const passwordChangedTimestamp = Math.floor(user.passwordChangedAt.getTime() / 1000);
      const tokenIssuedAt = payload.iat;

      this.logger.log(`Password changed: ${passwordChangedTimestamp}, Token issued: ${tokenIssuedAt}`);
      this.logger.log(`Changed AFTER token? ${passwordChangedTimestamp > tokenIssuedAt}`);

      if (passwordChangedTimestamp > tokenIssuedAt) {
        this.logger.warn('❌ REJECTING - Password changed after token issued');
        throw new UnauthorizedException('Password was changed. Please login again.');
      }
    } else {
      this.logger.warn('⚠️ passwordChangedAt is NULL');
    }

    this.logger.log('✅ Token validation passed');
    return { 
      userId: payload.sub, 
      email: payload.email 
    };
  }
}
