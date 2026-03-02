import { Body, Controller, Post, Get, Req, UseGuards, Logger, HttpCode } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() body: { name: string; email: string; password: string }) {
    this.logger.log(`📝 Registration attempt: ${body.email}`);
    return this.authService.register(body.name, body.email, body.password);
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: { email: string; password: string }) {
    this.logger.log(`🔐 Login attempt: ${body.email}`);
    return this.authService.login(body.email, body.password);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: any) {
    this.logger.log(`👤 User profile accessed: ID=${req.user.userId}, Email=${req.user.email}`);
    return req.user;
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  logout(@Req() req: any) {
    this.logger.log(`🚪 User logged out: ID=${req.user.userId}, Email=${req.user.email}`);
    return { message: 'Logged out successfully' };
  }

  @Post('forgot-password/send-otp')
  async sendOtp(@Body('email') email: string) {
    this.logger.log(`📧 OTP requested for: ${email}`);
    return this.authService.sendOtp(email);
  }

  @Post('forgot-password/verify-otp')
  async verifyOtp(@Body() body: { email: string; otp: string }) {
    this.logger.log(`🔐 OTP verification for: ${body.email}`);
    return this.authService.verifyOtp(body.email, body.otp);
  }

  // ✅ Add extensive logging here
  @Post('forgot-password/reset')
  async resetPassword(@Body() body: { token: string; newPassword: string }) {
    try {
      this.logger.log(`🔑 Password reset attempt`);
      this.logger.log(`Token received: ${body.token ? body.token.substring(0, 10) + '...' : 'MISSING'}`);
      this.logger.log(`New password length: ${body.newPassword ? body.newPassword.length : 0}`);
      
      const result = await this.authService.resetPassword(body.token, body.newPassword);
      
      this.logger.log(`✅ Password reset successful`);
      return result;
    } catch (error) {
      this.logger.error(`❌ Password reset error:`, error.message);
      this.logger.error(`Error stack:`, error.stack);
      throw error;
    }
  }
}
