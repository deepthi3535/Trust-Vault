import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, ApiError, type AuditEntry, type AuditVerification } from './api';

interface AuditPageProps {
  initialDocumentId?: string | null;
  onClearDocumentFilter?: () => void;
}

const ACTION_BADGE_MAP: Record<string, string> = {
  upload: 'badge-info',
  share: 'badge-download',
  revoke: 'badge-view',
  view: 'badge-private',
  download: 'badge-info',
  delete: 'badge-danger',
  access_denied: 'badge-danger',
  login: 'badge-private',
  register: 'badge-private',
  logout: 'badge-private',
};

export function AuditPage({ initialDocumentId, onClearDocumentFilter }: AuditPageProps) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [actionFilter, setActionFilter] = useState('');
  const [docFilter, setDocFilter] = useState(initialDocumentId || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDocFilter(initialDocumentId || '');
  }, [initialDocumentId]);

  async function loadAudit() {
    setLoading(true);
    setError(null);
    try {
      const [logRes, verifyRes] = await Promise.all([
        api.getAuditLog({
          action: actionFilter || undefined,
          documentId: docFilter || undefined,
        }),
        api.verifyAuditChain(),
      ]);
      setEntries(logRes.entries);
      setVerification(verifyRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load audit log');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAudit();
  }, [actionFilter, docFilter]);

  return (
    <div>
      {verification && (
        <div className={`alert ${verification.valid ? 'alert-success' : 'alert-error'}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {verification.valid ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
            <div>
              <strong>
                {verification.valid
                  ? 'Audit Chain Verified (Tamper-Evident)'
                  : `Audit Chain Integrity Failure at #${verification.brokenAtSeq}`}
              </strong>
              <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                {verification.valid
                  ? `${verification.totalEntries} contiguous entries · Head SHA-256: ${verification.headHash.slice(0, 16)}...`
                  : verification.reason}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => void loadAudit()}>
            <RefreshCw size={13} />
            Re-verify
          </button>
        </div>
      )}

      <div className="card">
        <div className="section-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2>Append-Only Security Audit Trail</h2>
            <div className="muted">
              Every security action is hash-chained and immutable — entries cannot be edited or deleted.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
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
            <select
              className="select"
              style={{ width: 170 }}
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">All actions</option>
              <option value="upload">upload</option>
              <option value="share">share</option>
              <option value="revoke">revoke</option>
              <option value="view">view</option>
              <option value="download">download</option>
              <option value="delete">delete</option>
              <option value="access_denied">access_denied</option>
              <option value="login">login</option>
              <option value="register">register</option>
            </select>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="muted">Loading audit entries...</div>
        ) : entries.length === 0 ? (
          <div className="muted" style={{ padding: '12px 0' }}>
            No matching audit entries found.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Timestamp (UTC)</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Document</th>
                  <th>Target</th>
                  <th>Hash</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono">#{entry.seq}</td>
                    <td className="mono">{new Date(entry.created_at).toISOString().replace('T', ' ').slice(0, 19)}</td>
                    <td>{entry.actor_email}</td>
                    <td>
                      <span className={`badge ${ACTION_BADGE_MAP[entry.action] || 'badge-private'}`}>
                        {entry.action}
                      </span>
                    </td>
                    <td>
                      {entry.document_title ? (
                        <div>
                          <div>{entry.document_title}</div>
                          <div className="mono muted">{entry.document_id?.slice(0, 8)}...</div>
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{entry.target_user_email || <span className="muted">—</span>}</td>
                    <td className="mono muted" title={entry.entry_hash}>
                      {entry.entry_hash.slice(0, 12)}...
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
