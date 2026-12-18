import { api } from '@/lib/api';

import type { LoginValues, RegisterValues } from './auth-schemas';
import type { AuthResponse } from './auth-session';

export async function registerAccount(values: RegisterValues): Promise<AuthResponse> {
  return await api.request<AuthResponse>('POST', '/auth/register', values);
}

export async function logIn(values: LoginValues): Promise<AuthResponse> {
  return await api.request<AuthResponse>('POST', '/auth/login', values);
}
