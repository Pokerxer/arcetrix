import { isMfaChallenge } from './mfa.service';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
const endpoint = `${API_URL}/api/roles/warehouse-access`;

export interface WarehouseRecipient {
  warehouse: string;
  subjectType: 'user' | 'role';
  subject: string;
}

export interface WarehouseGrant extends WarehouseRecipient {
  actions: string[];
  members: string[];
  /** Narrows location:* POS actions to these registers ('retail' or a shop id); empty/absent = all at the location. */
  registers?: string[];
}

export interface WarehouseAccessData {
  warehouses: { _id: string; name: string; code: string; isActive?: boolean }[];
  people: { _id: string; firstName: string; lastName?: string; email: string; customRole?: string }[];
  roles: { _id: string; name: string }[];
  grants: WarehouseGrant[];
  actions: Record<string, string>;
}

export class WarehouseAccessMfaRequired extends Error {}

async function request<T>(token: string, method: string, body?: WarehouseRecipient | WarehouseGrant, proof?: string): Promise<T> {
  const response = await fetch(endpoint, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(proof && { 'x-mfa-token': proof }),
    },
    body: body && JSON.stringify(body),
    cache: 'no-store',
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { message?: string };
    if (response.status === 403 && isMfaChallenge(result.message)) {
      throw new WarehouseAccessMfaRequired(result.message);
    }
    throw new Error(result.message || 'Warehouse access could not be updated');
  }
  return await response.json() as T;
}

export const warehouseAccessService = {
  async list(token: string) {
    const { data } = await request<{ data: WarehouseAccessData }>(token, 'GET');
    return data;
  },
  save: (token: string, grant: WarehouseGrant, proof?: string) => request(token, 'PUT', grant, proof),
  revoke: (token: string, recipient: WarehouseRecipient, proof?: string) => request(token, 'DELETE', recipient, proof),
};
