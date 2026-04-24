import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User, UserRole } from '../users/user.entity';
import { DriverProfile } from '../drivers/driver-profile.entity';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

describe('AuthService', () => {
  let service: AuthService;

  const mockUserRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockDriverRepository = {
    create: jest.fn(),
  };

  const mockJwtService = {
    sign: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: mockUserRepository },
        {
          provide: getRepositoryToken(DriverProfile),
          useValue: mockDriverRepository,
        },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should register a rider successfully', async () => {
    const dto = {
      name: 'Test',
      email: 'test@test.com',
      password: 'password',
      role: UserRole.RIDER,
    };
    mockUserRepository.findOne.mockResolvedValue(null);
    mockUserRepository.create.mockReturnValue(dto);

    const result = await service.register(dto);

    expect(result).toEqual({ message: 'User registered successfully' });
    expect(mockUserRepository.save).toHaveBeenCalled();
  });

  it('should throw ConflictException if user exists', async () => {
    const dto = {
      name: 'Test',
      email: 'test@test.com',
      password: 'password',
      role: UserRole.RIDER,
    };
    mockUserRepository.findOne.mockResolvedValue({ id: '1' });

    await expect(service.register(dto)).rejects.toThrow(ConflictException);
  });

  it('should login successfully and return a token', async () => {
    const user = {
      id: '1',
      email: 'test@test.com',
      password: await bcrypt.hash('password', 10),
      role: UserRole.RIDER,
    };
    mockUserRepository.findOne.mockResolvedValue(user);
    mockJwtService.sign.mockReturnValue('test-token');

    const result = await service.login({
      email: 'test@test.com',
      password: 'password',
    });

    expect(result).toHaveProperty('access_token', 'test-token');
    expect(result.user.email).toBe('test@test.com');
  });

  it('should throw UnauthorizedException for wrong password', async () => {
    const user = {
      id: '1',
      email: 'test@test.com',
      password: await bcrypt.hash('password', 10),
      role: UserRole.RIDER,
    };
    mockUserRepository.findOne.mockResolvedValue(user);

    await expect(
      service.login({ email: 'test@test.com', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
