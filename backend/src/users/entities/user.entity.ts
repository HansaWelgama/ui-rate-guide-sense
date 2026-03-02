import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column()
  password: string;

  // ✅ FIX: Add | null to the type
  @Column({ nullable: true, type: 'varchar' })
  resetPasswordToken: string | null;

  @Column({ nullable: true, type: 'timestamp' })
  resetPasswordExpires: Date | null;

  // ✅ NEW FIELD
  @Column({ nullable: true, type: 'timestamp' })
  passwordChangedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
