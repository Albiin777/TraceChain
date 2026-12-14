import { RoleName, UserStatus } from './enums';

export interface User {
  userId: string;
  name: string;
  email: string;
  role: RoleName;
  organization?: string;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Retailer {
  retailerId: string;
  userId?: string;
  name: string;
  contactEmail?: string;
  contactNumber?: string;
  address?: string;
  createdAt: string;
}

export interface MockAuthAccount {
  user: User;
  title: string;
  subtitle: string;
  password: string;
}
