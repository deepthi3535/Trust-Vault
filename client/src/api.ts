export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface OwnedDocument {
  id: string;
  owner_id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
  updated_at: string;
  active_share_count: number;
}

export interface SharedDocument {
  id: string;
  owner_id: string;
  owner_email: string;
  owner_name: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
  updated_at: string;
  permission: 'view' | 'download';
  share_id: string;
  share_token: string;
  shared_at: string;
}

export interface DocumentShare {
  id: string;
  user_id: string;
  email: string;
  name: string;
  permission: 'view' | 'download';
  share_token: string;
  created_at: string;
}

export interface AuditEntry {
  seq: number;
  id: string;
  actor_id: string | null;
  actor_email: string;
  action: string;
  document_id: string | null;
  document_owner_id: string | null;
  document_title: string | null;
  target_user_id: string | null;
  target_user_email: string | null;
  details: string;
  ip_address: string;
  created_at: string;
  prev_hash: string;
  entry_hash: string;
}

export interface AuditVerification {
  valid: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq: number | null;
  reason: string | null;
}

class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('/api/auth/me'),

  register: (payload: { name: string; email: string; password: string }) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  listDocuments: () =>
    request<{ owned: OwnedDocument[]; shared: SharedDocument[] }>('/api/documents'),

  uploadDocument: (file: File, title?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (title && title.trim()) {
      form.append('title', title.trim());
    }
    return request<{ document: OwnedDocument }>('/api/documents', {
      method: 'POST',
      body: form,
    });
  },

  getDocument: (id: string) =>
    request<{
      document: OwnedDocument;
      access: 'owner' | 'admin' | 'view' | 'download';
      shares: DocumentShare[];
    }>(`/api/documents/${encodeURIComponent(id)}`),

  deleteDocument: (id: string) =>
    request<{ deleted: boolean }>(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listShares: (documentId: string) =>
    request<{ shares: DocumentShare[] }>(`/api/documents/${encodeURIComponent(documentId)}/shares`),

  grantShare: (documentId: string, payload: { email: string; permission: 'view' | 'download' }) =>
    request<{ share: DocumentShare }>(`/api/documents/${encodeURIComponent(documentId)}/shares`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  revokeShare: (documentId: string, userIdOrShareId: string) =>
    request<{ revoked: boolean }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userIdOrShareId)}`,
      { method: 'DELETE' }
    ),

  resolveShareToken: (token: string) =>
    request<{ document: OwnedDocument; access: 'view' | 'download' }>(
      `/api/shares/${encodeURIComponent(token)}`
    ),

  getDocumentAudit: (documentId: string) =>
    request<{ entries: AuditEntry[] }>(`/api/documents/${encodeURIComponent(documentId)}/audit`),

  getAuditLog: (params?: { action?: string; documentId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.documentId) qs.set('documentId', params.documentId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: AuditEntry[] }>(`/api/audit${suffix}`);
  },

  verifyAuditChain: () => request<AuditVerification>('/api/audit/verify'),
};

export { ApiError };
