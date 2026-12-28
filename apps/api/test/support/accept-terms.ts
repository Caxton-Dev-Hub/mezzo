import type { Server } from 'node:http';
import type { EscrowDetailResponse } from '@mezzo/shared-types';
import request, { Response } from 'supertest';

export async function acceptTerms(
  server: Server,
  escrowId: string,
  accessToken: string,
): Promise<Response> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const detail = await request(server).get(`/escrows/${escrowId}`).set(headers);
  const { version } = detail.body as EscrowDetailResponse;
  return request(server).post(`/escrows/${escrowId}/accept-terms`).set(headers).send({ version });
}
