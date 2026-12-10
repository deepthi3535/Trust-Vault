import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  KeyRound,
  LayoutList,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Share2,
  ShieldOff,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { api, ApiError, type AuditEntry, type AuditStats, type AuditVerification } from './api';
import { VerificationShield3D } from './components/Security3D';

interface AuditPageProps {
  initialDocumentId?: string | null;
  onClearDocumentFilter?: () => void;
}

const ACTION_BADGE_MAP: Record<string, string> = {
  upload: 'tv-badge-blue',
  share: 'tv-badge-violet',
  permission_change: 'tv-badge-cyan',
  revoke: 'tv-badge-warning',
  view: 'tv-badge-neutral',
  download: 'tv-badge-violet',
  delete: 'tv-badge-danger',
  access_denied: 'tv-badge-danger',
  login_failed: 'tv-badge-danger',
  login: 'tv-badge-success',
  register: 'tv-badge-success',
  logout: 'tv-badge-neutral',
  profile_update: 'tv-badge-neutral',
  password_change: 'tv-badge-warning',
  session_revoke: 'tv-badge-warning',
};

function ActionIcon({ action }: { action: string }) {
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

function formatAuditDetails(raw: string): string {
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

export function AuditPage({ initialDocumentId, onClearDocumentFilter }: AuditPageProps) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [actionFilter, setActionFilter] = useState('');
  const [docFilter, setDocFilter] = useState(initialDocumentId || '');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [copiedHead, setCopiedHead] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDocFilter(initialDocumentId || '');
    setPage(1);
  }, [initialDocumentId]);

  async function loadAudit(targetPage = page) {
    setLoading(true);
    setError(null);
    try {
      const [logRes, verifyRes] = await Promise.all([
        api.getAuditLog({
          action: actionFilter || undefined,
          documentId: docFilter || undefined,
          search: search || undefined,
          page: targetPage,
          pageSize: 25,
        }),
        api.verifyAuditChain(),
      ]);
      setEntries(logRes.entries);
      setStats(logRes.stats);
      setTotal(logRes.total);
      setTotalPages(logRes.totalPages);
      setPage(logRes.page);
      setVerification(verifyRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load audit log');
    } finally {
      setLoading(false);
    }
  }

  async function handleReverify() {
    setVerifying(true);
    try {
      const verifyRes = await api.verifyAuditChain();
      setVerification(verifyRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Chain verification failed');
    } finally {
      setVerifying(false);
    }
  }

  async function copyHeadHash(hash: string) {
    await navigator.clipboard.writeText(hash);
    setCopiedHead(true);
    setTimeout(() => setCopiedHead(false), 1800);
  }

  useEffect(() => {
    void loadAudit(1);
  }, [actionFilter, docFilter, search]);

  return (
    <div>
      <div className="tv-page-header">
        <div>
          <h1 className="tv-page-title">TrustVault Security Intelligence</h1>
          <p className="tv-muted" style={{ margin: '4px 0 0' }}>
            Append-only SHA-256 hash-chained audit trail. Tampering or deletions are detected immediately.
          </p>
        </div>
        <button
          type="button"
          className="tv-btn tv-btn-primary"
          disabled={verifying}
          onClick={() => void handleReverify()}
        >
          <RefreshCw size={14} />
          {verifying ? 'Verifying Chain...' : 'Re-verify Chain'}
        </button>
      </div>

      {/* Glowing 3D Verification Section */}
      {verification && (
        <div
          className="tv-card"
          role="status"
          style={{
            marginBottom: 20,
            background: verification.valid
              ? 'linear-gradient(135deg, #ffffff 0%, #edfcf4 60%, #e8fafe 100%)'
              : 'linear-gradient(135deg, #ffffff 0%, #fff1f3 100%)',
            borderColor: verification.valid ? '#b7f0d3' : '#fac4cd',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 18,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <VerificationShield3D valid={verification.valid} size={82} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.12rem' }}>
                  {verification.valid
                    ? verification.totalEntries === 0
                      ? 'Audit Chain Initialized (0 entries)'
                      : 'Hash Chain Verified — Integrity Intact'
                    : `COMPROMISED AUDIT CHAIN AT #${verification.brokenAtSeq}`}
                </h2>
                <span className={`tv-badge ${verification.valid ? 'tv-badge-success' : 'tv-badge-danger'}`}>
                  {verification.valid ? 'VERIFIED' : 'COMPROMISED'}
                </span>
              </div>
              <div className="tv-muted" style={{ marginTop: 4 }}>
                {verification.valid
                  ? `${verification.totalEntries} total contiguous entries verified from genesis #1 to head.`
                  : verification.reason}
              </div>
              <div className="tv-mono tv-muted" style={{ marginTop: 4, fontSize: '0.75rem' }}>
                Head SHA-256: {verification.headHash}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="tv-btn tv-btn-sm"
            onClick={() => void copyHeadHash(verification.headHash)}
          >
            {copiedHead ? <Check size={13} /> : <Copy size={13} />}
            {copiedHead ? 'Copied' : 'Copy Head Hash'}
          </button>
        </div>
      )}

      {/* 5 Real Backend Statistics */}
      {stats && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 14,
            marginBottom: 20,
          }}
        >
          <div className="tv-stat-card tv-stat-accent-violet">
            <div>
              <div className="tv-stat-label">Total Events</div>
              <div className="tv-stat-value">{stats.totalEvents}</div>
            </div>
          </div>
          <div className="tv-stat-card tv-stat-accent-emerald">
            <div>
              <div className="tv-stat-label">Logins</div>
              <div className="tv-stat-value">{stats.logins}</div>
            </div>
          </div>
          <div className="tv-stat-card tv-stat-accent-blue">
            <div>
              <div className="tv-stat-label">Uploads</div>
              <div className="tv-stat-value">{stats.uploads}</div>
            </div>
          </div>
          <div className="tv-stat-card tv-stat-accent-cyan">
            <div>
              <div className="tv-stat-label">Shares</div>
              <div className="tv-stat-value">{stats.shares}</div>
            </div>
          </div>
          <div className="tv-stat-card" style={{ borderTop: '3px solid var(--warning)' }}>
            <div>
              <div className="tv-stat-label">Revocations</div>
              <div className="tv-stat-value">{stats.revocations}</div>
            </div>
          </div>
        </div>
      )}

      <div className="tv-card">
        <div className="tv-section-header">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
            <div className="tv-input-icon-wrap" style={{ maxWidth: 290, flex: 1, minWidth: 200 }}>
              <Search size={15} className="tv-input-icon" />
              <input
                aria-label="Search audit trail"
                className="tv-input"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search actor, document, target..."
              />
            </div>

            <select
              aria-label="Filter by audit action"
              className="tv-select"
              style={{ maxWidth: 205 }}
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">All actions</option>
              <option value="upload">upload</option>
              <option value="share">share</option>
              <option value="permission_change">permission_change</option>
              <option value="revoke">revoke</option>
              <option value="view">view</option>
              <option value="download">download</option>
              <option value="delete">delete</option>
              <option value="access_denied">access_denied</option>
              <option value="login">login</option>
              <option value="logout">logout</option>
              <option value="register">register</option>
              <option value="profile_update">profile_update</option>
              <option value="password_change">password_change</option>
              <option value="session_revoke">session_revoke</option>
            </select>

            {docFilter && (
              <button
                type="button"
                className="tv-btn tv-btn-sm"
                onClick={() => {
                  setDocFilter('');
                  onClearDocumentFilter?.();
                }}
              >
                Clear doc filter ({docFilter.slice(0, 8)}...)
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`tv-btn tv-btn-sm ${viewMode === 'table' ? 'tv-btn-primary' : ''}`}
              onClick={() => setViewMode('table')}
            >
              Table
            </button>
            <button
              type="button"
              className={`tv-btn tv-btn-sm ${viewMode === 'timeline' ? 'tv-btn-primary' : ''}`}
              onClick={() => setViewMode('timeline')}
            >
              <LayoutList size={13} />
              Timeline
            </button>
          </div>
        </div>

        {error && (
          <div className="tv-alert tv-alert-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="tv-skeleton" style={{ height: 40 }} />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="tv-muted" style={{ padding: '26px 0', textAlign: 'center' }}>
            No matching audit entries found.
          </div>
        ) : viewMode === 'table' ? (
          <div className="tv-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Timestamp (UTC)</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Document</th>
                  <th>Target / Details</th>
                  <th>Entry Hash</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="tv-mono">#{entry.seq}</td>
                    <td className="tv-mono">
                      {new Date(entry.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                    </td>
                    <td>{entry.actor_email}</td>
                    <td>
                      <span className={`tv-badge ${ACTION_BADGE_MAP[entry.action] || 'tv-badge-neutral'}`}>
                        <ActionIcon action={entry.action} />
                        {entry.action}
                      </span>
                    </td>
                    <td>
                      {entry.document_title ? (
                        <div>
                          <div style={{ fontWeight: 600 }}>{entry.document_title}</div>
                          <div className="tv-mono tv-muted">{entry.document_id?.slice(0, 8)}...</div>
                        </div>
                      ) : (
                        <span className="tv-muted">—</span>
                      )}
                    </td>
                    <td>
                      {entry.target_user_email && (
                        <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{entry.target_user_email}</div>
                      )}
                      <div className="tv-muted" style={{ fontSize: '0.76rem' }}>
                        {formatAuditDetails(entry.details)}
                      </div>
                    </td>
                    <td className="tv-mono tv-muted" title={`prev: ${entry.prev_hash}\nentry: ${entry.entry_hash}`}>
                      {entry.entry_hash.slice(0, 12)}...
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tv-timeline">
            {entries.map((entry) => (
              <div key={entry.id} className="tv-timeline-item">
                <span className="tv-mono tv-badge tv-badge-neutral">#{entry.seq}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className={`tv-badge ${ACTION_BADGE_MAP[entry.action] || 'tv-badge-neutral'}`}>
                      <ActionIcon action={entry.action} />
                      {entry.action}
                    </span>
                    <strong style={{ fontSize: '0.86rem' }}>{entry.actor_email}</strong>
                    {entry.document_title && (
                      <span className="tv-muted" style={{ fontSize: '0.82rem' }}>
                        on <strong>{entry.document_title}</strong>
                      </span>
                    )}
                    {entry.target_user_email && (
                      <span className="tv-muted" style={{ fontSize: '0.82rem' }}>
                        → {entry.target_user_email}
                      </span>
                    )}
                  </div>
                  <div className="tv-muted tv-mono" style={{ fontSize: '0.74rem', marginTop: 4 }}>
                    {new Date(entry.created_at).toISOString()} · hash {entry.entry_hash.slice(0, 16)}... ·{' '}
                    {formatAuditDetails(entry.details)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="tv-pagination">
            <span className="tv-muted">
              Page {page} of {totalPages} ({total} matching entries)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="tv-btn tv-btn-sm"
                disabled={page <= 1}
                onClick={() => void loadAudit(page - 1)}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <button
                type="button"
                className="tv-btn tv-btn-sm"
                disabled={page >= totalPages}
                onClick={() => void loadAudit(page + 1)}
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
