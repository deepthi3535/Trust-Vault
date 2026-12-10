import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api, ApiError, type AuditEntry, type AuditVerification } from './api';

interface AuditPageProps {
  initialDocumentId?: string | null;
  onClearDocumentFilter?: () => void;
}

const ACTION_BADGE_MAP: Record<string, string> = {
  upload: 'badge-info',
  share: 'badge-download',
  permission_change: 'badge-sky',
  revoke: 'badge-view',
  view: 'badge-private',
  download: 'badge-info',
  delete: 'badge-danger',
  access_denied: 'badge-danger',
  login_failed: 'badge-danger',
  login: 'badge-private',
  register: 'badge-private',
  logout: 'badge-private',
  profile_update: 'badge-private',
  password_change: 'badge-view',
  session_revoke: 'badge-view',
};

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
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [actionFilter, setActionFilter] = useState('');
  const [docFilter, setDocFilter] = useState(initialDocumentId || '');
  const [search, setSearch] = useState('');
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
      <div className="page-header">
        <div>
          <h1 className="page-title">Security Audit Trail</h1>
          <p className="page-subtitle">
            Append-only, SHA-256 hash-chained log. Entries cannot be altered or deleted through the app.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={verifying}
          onClick={() => void handleReverify()}
        >
          <RefreshCw size={14} />
          {verifying ? 'Verifying Chain...' : 'Re-verify Chain'}
        </button>
      </div>

      {verification && (
        <div className={`alert ${verification.valid ? 'alert-success' : 'alert-error'}`} role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {verification.valid ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}
            <div>
              <strong>
                {verification.valid
                  ? verification.totalEntries === 0
                    ? 'Audit Chain Ready (0 entries recorded yet)'
                    : 'Audit Chain Verified — Integrity Intact'
                  : `COMPROMISED AUDIT CHAIN DETECTED AT #${verification.brokenAtSeq}`}
              </strong>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                {verification.valid
                  ? `${verification.totalEntries} contiguous entries · Head SHA-256: ${verification.headHash.slice(0, 18)}...`
                  : verification.reason}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copyHeadHash(verification.headHash)}
            >
              {copiedHead ? <Check size={13} /> : <Copy size={13} />}
              {copiedHead ? 'Copied Hash' : 'Copy Head Hash'}
            </button>
            <span className={`badge ${verification.valid ? 'badge-download' : 'badge-danger'}`}>
              {verification.valid ? 'VERIFIED' : 'COMPROMISED'}
            </span>
          </div>
        </div>
      )}

      {verification && (
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="stat-card stat-card-indigo">
            <div>
              <div className="stat-label">Total Chain Entries</div>
              <div className="stat-value">{verification.totalEntries}</div>
            </div>
          </div>
          <div className="stat-card stat-card-sky">
            <div>
              <div className="stat-label">Matching Your Scope</div>
              <div className="stat-value">{total}</div>
            </div>
          </div>
          <div className="stat-card stat-card-emerald">
            <div>
              <div className="stat-label">Latest Visible Activity</div>
              <div style={{ marginTop: 8, fontWeight: 700, fontSize: '0.96rem' }}>
                {entries[0] ? `${entries[0].action} (#${entries[0].seq})` : 'None'}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="section-header">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
            <div className="input-with-icon" style={{ maxWidth: 290, flex: 1, minWidth: 200 }}>
              <Search size={15} className="input-leading-icon" />
              <input
                aria-label="Search audit trail"
                className="input"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search actor, document, target..."
              />
            </div>

            <select
              aria-label="Filter by audit action"
              className="select"
              style={{ maxWidth: 200 }}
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
                className="btn btn-sm"
                onClick={() => {
                  setDocFilter('');
                  onClearDocumentFilter?.();
                }}
              >
                Clear doc filter ({docFilter.slice(0, 8)}...)
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton" style={{ height: 40 }} />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
            No matching audit entries found.
          </div>
        ) : (
          <>
            <div className="table-wrap">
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
                      <td className="mono">#{entry.seq}</td>
                      <td className="mono">
                        {new Date(entry.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                      </td>
                      <td>{entry.actor_email}</td>
                      <td>
                        <span className={`badge ${ACTION_BADGE_MAP[entry.action] || 'badge-private'}`}>
                          {entry.action}
                        </span>
                      </td>
                      <td>
                        {entry.document_title ? (
                          <div>
                            <div style={{ fontWeight: 500 }}>{entry.document_title}</div>
                            <div className="mono muted">{entry.document_id?.slice(0, 8)}...</div>
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        {entry.target_user_email && (
                          <div style={{ fontWeight: 500, fontSize: '0.82rem' }}>{entry.target_user_email}</div>
                        )}
                        <div className="muted" style={{ fontSize: '0.76rem' }}>
                          {formatAuditDetails(entry.details)}
                        </div>
                      </td>
                      <td className="mono muted" title={`prev: ${entry.prev_hash}\nentry: ${entry.entry_hash}`}>
                        {entry.entry_hash.slice(0, 12)}...
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="pagination">
                <span className="muted">
                  Page {page} of {totalPages} ({total} entries)
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page <= 1}
                    onClick={() => void loadAudit(page - 1)}
                  >
                    <ChevronLeft size={14} />
                    Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page >= totalPages}
                    onClick={() => void loadAudit(page + 1)}
                  >
                    Next
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
