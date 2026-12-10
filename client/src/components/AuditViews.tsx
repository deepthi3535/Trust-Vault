import {
  AlertTriangle,
  Download,
  Eye,
  KeyRound,
  LogIn,
  LogOut,
  Share2,
  ShieldOff,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { AuditEntry } from '../api';

export const ACTION_BADGE_MAP: Record<string, string> = {
  upload: 'obs-badge-sky',
  share: 'obs-badge-violet',
  permission_change: 'obs-badge-sky',
  revoke: 'obs-badge-warning',
  view: 'obs-badge-neutral',
  download: 'obs-badge-violet',
  delete: 'obs-badge-danger',
  access_denied: 'obs-badge-danger',
  login_failed: 'obs-badge-danger',
  login: 'obs-badge-success',
  register: 'obs-badge-success',
  logout: 'obs-badge-neutral',
  profile_update: 'obs-badge-neutral',
  password_change: 'obs-badge-warning',
  session_revoke: 'obs-badge-warning',
};

export function ActionIcon({ action }: { action: string }) {
  switch (action) {
    case 'login':
      return <LogIn size={12} />;
    case 'logout':
      return <LogOut size={12} />;
    case 'register':
      return <UserPlus size={12} />;
    case 'upload':
      return <Upload size={12} />;
    case 'share':
    case 'permission_change':
      return <Share2 size={12} />;
    case 'revoke':
      return <ShieldOff size={12} />;
    case 'view':
      return <Eye size={12} />;
    case 'download':
      return <Download size={12} />;
    case 'delete':
      return <Trash2 size={12} />;
    case 'password_change':
    case 'session_revoke':
      return <KeyRound size={12} />;
    case 'access_denied':
    case 'login_failed':
      return <AlertTriangle size={12} />;
    default:
      return null;
  }
}

export function formatAuditDetails(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const keys = Object.keys(parsed);
    if (keys.length === 0) return '—';
    return keys
      .slice(0, 3)
      .map((k) => `${k}: ${String(parsed[k])}`)
      .join(' · ');
  } catch {
    return '—';
  }
}

export function AuditTable({ entries }: { entries: AuditEntry[] }) {
  return (
    <div className="obs-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Sequence</th>
            <th>Timestamp (UTC)</th>
            <th>Actor</th>
            <th>Action</th>
            <th>Document</th>
            <th>Hash</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className="obs-mono">#{entry.seq}</td>
              <td className="obs-mono">
                {new Date(entry.created_at).toISOString().replace('T', ' ').slice(0, 19)}
              </td>
              <td>
                <div>{entry.actor_email}</div>
                {entry.target_user_email && (
                  <div className="obs-muted" style={{ fontSize: '0.74rem' }}>
                    Target: {entry.target_user_email}
                  </div>
                )}
              </td>
              <td>
                <span className={`obs-badge ${ACTION_BADGE_MAP[entry.action] || 'obs-badge-neutral'}`}>
                  <ActionIcon action={entry.action} />
                  {entry.action}
                </span>
              </td>
              <td>
                {entry.document_title ? (
                  <div>
                    <div style={{ fontWeight: 500 }}>{entry.document_title}</div>
                    <div className="obs-mono obs-muted">{entry.document_id?.slice(0, 8)}...</div>
                  </div>
                ) : (
                  <span className="obs-muted">—</span>
                )}
              </td>
              <td className="obs-mono obs-muted" title={`prev: ${entry.prev_hash}\nentry: ${entry.entry_hash}`}>
                {entry.entry_hash.slice(0, 14)}...
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AuditTimeline({ entries }: { entries: AuditEntry[] }) {
  return (
    <div className="obs-timeline">
      {entries.map((entry) => (
        <div key={entry.id} className="obs-timeline-item">
          <span className="obs-mono obs-badge obs-badge-neutral">#{entry.seq}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={`obs-badge ${ACTION_BADGE_MAP[entry.action] || 'obs-badge-neutral'}`}>
                <ActionIcon action={entry.action} />
                {entry.action}
              </span>
              <strong style={{ fontSize: '0.85rem' }}>{entry.actor_email}</strong>
              {entry.document_title && (
                <span className="obs-muted" style={{ fontSize: '0.82rem' }}>
                  on <strong>{entry.document_title}</strong>
                </span>
              )}
              {entry.target_user_email && (
                <span className="obs-muted" style={{ fontSize: '0.82rem' }}>
                  → {entry.target_user_email}
                </span>
              )}
            </div>
            <div className="obs-muted obs-mono" style={{ fontSize: '0.73rem', marginTop: 4 }}>
              {new Date(entry.created_at).toISOString()} · hash {entry.entry_hash.slice(0, 16)}... ·{' '}
              {formatAuditDetails(entry.details)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
