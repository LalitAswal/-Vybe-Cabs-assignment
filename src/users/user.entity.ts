import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  OneToOne,
} from 'typeorm';
import { DriverProfile } from '../drivers/driver-profile.entity';

export enum UserRole {
  RIDER = 'rider',
  DRIVER = 'driver',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ select: false })
  password: string;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.RIDER })
  role: UserRole;

  @CreateDateColumn()
  createdAt: Date;

  @OneToOne(() => DriverProfile, (profile) => profile.user, { cascade: true })
  driverProfile?: DriverProfile;
}
