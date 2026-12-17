import { useMutation } from '@tanstack/react-query';
import type { GoogleLoginDto } from '@mezzo/shared-types';
import { googleLoginRequest } from '../lib/api-client';
import { useAuthStore } from '../lib/auth';

export function useGoogleLogin() {
  const setAuth = useAuthStore((state) => state.setAuth);

  return useMutation({
    mutationFn: (dto: GoogleLoginDto) => googleLoginRequest(dto),
    onSuccess: (result) => {
      setAuth(result.accessToken, result.refreshToken, {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        isVerified: result.user.emailVerified,
      });
    },
  });
}
