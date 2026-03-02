import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  create(userData: Partial<User>) {
    const user = this.usersRepository.create(userData);
    return this.usersRepository.save(user);
  }

  findByEmail(email: string) {
    return this.usersRepository.findOne({ where: { email } });
  }

  findById(id: number) {
    return this.usersRepository.findOne({ where: { id } });
  }

  async updateResetToken(userId: number, token: string, expiresAt: Date) {
    await this.usersRepository.update(userId, {
      resetPasswordToken: token,
      resetPasswordExpires: expiresAt,
    });
  }

  async findByResetToken(token: string): Promise<User | null> {
    return this.usersRepository.findOne({
      where: {
        resetPasswordToken: token,
        resetPasswordExpires: MoreThan(new Date()),
      },
    });
  }

  // ✅ UPDATE THIS METHOD - Add passwordChangedAt
  async updatePassword(userId: number, hashedPassword: string) {
    await this.usersRepository.update(userId, {
      password: hashedPassword,
      passwordChangedAt: new Date(), // ✅ ADD THIS LINE
    });
  }

  async clearResetToken(userId: number) {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (user) {
      user.resetPasswordToken = null;
      user.resetPasswordExpires = null;
      await this.usersRepository.save(user);
    }
  }
}
