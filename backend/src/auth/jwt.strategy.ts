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
    // NO LOGS HERE - completely silent unless error

    const user = await this.usersService.findById(payload.sub);

    if (!user) {
      this.logger.warn('User not found');
      throw new UnauthorizedException('User no longer exists');
    }

    if (user.passwordChangedAt) {
      const passwordChangedTimestamp = Math.floor(user.passwordChangedAt.getTime() / 1000);
      const tokenIssuedAt = payload.iat;

      if (passwordChangedTimestamp > tokenIssuedAt) {
        this.logger.warn('Password changed after token issued');
        throw new UnauthorizedException('Password was changed. Please login again.');
      }
    }

    // Silent success - returns user data, no log spam
    return {
      userId: payload.sub,
      email: payload.email,
    };
  }
}
