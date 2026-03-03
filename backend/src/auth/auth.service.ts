import { Injectable, UnauthorizedException, BadRequestException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(name: string, email: string, password: string) {
    if (!name || !email || !password) {
      throw new BadRequestException('Name, email, and password are required');
    }

    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      this.logger.warn(`Registration failed: Email already exists - ${email}`);
      throw new BadRequestException('Email already exists');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await this.usersService.create({
      name,
      email,
      password: hashedPassword,
    });

    this.logger.log(`User registered: ID=${user.id}, Email=${email}, Name=${name}`);
    return { message: 'User registered successfully', userId: user.id };
  }

  async login(email: string, password: string) {
    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const user = await this.usersService.findByEmail(email);
    if (!user) {
      this.logger.warn(`Login failed: User not found - ${email}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      this.logger.warn(`Login failed: Invalid password - ${email}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = { sub: user.id, email: user.email };
    const access_token = await this.jwtService.signAsync(payload);

    this.logger.log(`User logged in: ID=${user.id}, Email=${email}, Name=${user.name}`);

    return {
      access_token,
      user: { id: user.id, name: user.name, email: user.email },
    };
  }


  async sendOtp(email: string) {
    const user = await this.usersService.findByEmail(email);
    
    if (!user) {
      this.logger.warn(`OTP requested for non-existent email: ${email}`);
      return { message: 'If that email exists, we sent an OTP' };
    }


    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    

    const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');


    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 10);


    await this.usersService.updateResetToken(user.id, hashedOtp, expiresAt);

    this.logger.log(`OTP generated for: ${email}`);


    console.log('\n === OTP FOR DEVELOPMENT ===');
    console.log(`Email: ${email}`);
    console.log(`OTP: ${otp}`);
    console.log(`Expires: ${expiresAt.toLocaleString()}`);
    console.log('==============================\n');

    return { 
      message: 'If that email exists, we sent an OTP',
      otp: otp
    };
  }


  async verifyOtp(email: string, otp: string) {
    if (!otp || otp.length !== 4) {
      throw new BadRequestException('Invalid OTP format');
    }

    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new BadRequestException('Invalid email or OTP');
    }

    const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');

  
    if (user.resetPasswordToken !== hashedOtp) {
      this.logger.warn(`Invalid OTP for: ${email}`);
      throw new BadRequestException('Invalid OTP');
    }


    if (!user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
      this.logger.warn(`Expired OTP for: ${email}`);
      throw new BadRequestException('OTP has expired');
    }

    this.logger.log(`OTP verified for: ${email}`);


    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');


    const tokenExpiresAt = new Date();
    tokenExpiresAt.setHours(tokenExpiresAt.getHours() + 1);

    await this.usersService.updateResetToken(user.id, hashedResetToken, tokenExpiresAt);

    return { 
      message: 'OTP verified successfully',
      resetToken: resetToken
    };
  }

  async resetPassword(token: string, newPassword: string) {
    try {
      this.logger.log('Reset password attempt');
      
      if (!token || !newPassword) {
        throw new BadRequestException('Token and new password are required');
      }

      if (newPassword.length < 6) {
        throw new BadRequestException('Password must be at least 6 characters');
      }


      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');


      const user = await this.usersService.findByResetToken(hashedToken);

      if (!user) {
        this.logger.warn('Invalid or expired reset token');
        throw new BadRequestException('Invalid or expired reset token');
      }

  
      if (!user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
        this.logger.warn(`Expired reset token for: ${user.email}`);
        throw new BadRequestException('Reset token has expired');
      }


      const hashedPassword = await bcrypt.hash(newPassword, 10);

  
      await this.usersService.updatePassword(user.id, hashedPassword);
      await this.usersService.clearResetToken(user.id);

      this.logger.log(`Password reset successful for: ${user.email}`);

      return { message: 'Password reset successful. You can now login.' };
    } catch (error) {
      this.logger.error('Reset password error:', error);
      throw error;
    }
  }
}
