export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  status: string;
  created_at: string;
}

export interface OwnedDocument {
  id: string;
  owner_id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  storage_key?: string;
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

export interface DashboardData {
  stats: {
    totalDocuments: number;
    ownedDocuments: number;
    sharedWithMeDocuments: number;
    activeSharesGranted: number;
  };
  recentDocuments: Array<{
    id: string;
    title: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    access: 'owner' | 'view' | 'download';
    owner_email?: string;
    timestamp: string;
  }>;
  recentActivity: AuditEntry[];
  auditStatus: AuditVerification;
}

export interface ProfileData {
  user: User;
  stats: {
    ownedDocuments: number;
    sharedWithMeDocuments: number;
    sharedByMeDocuments: number;
  };
  recentActivity: AuditEntry[];
}

export interface SessionInfo {
  id: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
  expires_at: string;
  is_current: boolean;
}

export interface AuditStats {
  totalEvents: number;
  logins: number;
  uploads: number;
  shares: number;
  revocations: number;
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

  register: (payload: { name: string; email: string; password: string; confirmPassword?: string }) =>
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

  getDashboard: () => request<DashboardData>('/api/dashboard'),

  getProfile: () => request<ProfileData>('/api/profile'),

  updateProfile: (payload: { name: string }) =>
    request<{ user: User }>('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword?: string;
  }) =>
    request<{ ok: boolean; revokedOtherSessions: number }>('/api/profile/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSessions: () => request<{ sessions: SessionInfo[] }>('/api/profile/sessions'),

  revokeSession: (publicId: string) =>
    request<{ ok: boolean }>(`/api/profile/sessions/${encodeURIComponent(publicId)}`, {
      method: 'DELETE',
    }),

  revokeOtherSessions: () =>
    request<{ ok: boolean; revokedCount: number }>('/api/profile/sessions/revoke-others', {
      method: 'POST',
    }),

  listDocuments: (params?: { search?: string; type?: string; sharing?: string; sort?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.type && params.type !== 'all') qs.set('type', params.type);
    if (params?.sharing && params.sharing !== 'all') qs.set('sharing', params.sharing);
    if (params?.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ owned: OwnedDocument[]; shared: SharedDocument[] }>(`/api/documents${suffix}`);
  },

  uploadDocument: (file: File, title?: string, onProgress?: (pct: number) => void) =>
    new Promise<{ document: OwnedDocument }>((resolve, reject) => {
      const form = new FormData();
      form.append('file', file);
      if (title && title.trim()) {
        form.append('title', title.trim());
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/documents');
      xhr.withCredentials = true;

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };

      xhr.onload = () => {
        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(xhr.responseText || '{}');
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve(data as { document: OwnedDocument });
        } else {
          reject(new ApiError(String(data.error || `Upload failed (${xhr.status})`), xhr.status));
        }
      };

      xhr.onerror = () => reject(new ApiError('Network error during upload', 0));
      xhr.send(form);
    }),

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

  updateSharePermission: (
    documentId: string,
    userIdOrShareId: string,
    permission: 'view' | 'download'
  ) =>
    request<{ share: DocumentShare }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userIdOrShareId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission }),
      }
    ),

  revokeShare: (documentId: string, userIdOrShareId: string) =>
    request<{ revoked: boolean }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userIdOrShareId)}`,
      { method: 'DELETE' }
    ),

  resolveShareToken: (token: string) =>
    request<{ document: OwnedDocument; access: 'view' | 'download' }>(
      `/api/shares/${encodeURIComponent(token)}`
    ),

  getAuditLog: (params?: {
    action?: string;
    documentId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.documentId) qs.set('documentId', params.documentId);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      entries: AuditEntry[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      stats: AuditStats;
    }>(`/api/audit${suffix}`);
  },

  verifyAuditChain: () => request<AuditVerification>('/api/audit/verify'),
};

export { ApiError };
