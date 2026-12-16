export function accessTokenCutoffKey(userId: string): string {
  return `auth:access-cutoff:${userId}`;
}
