import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Trash2, UserPlus, X } from 'lucide-react';
import { api, ApiError, type DocumentShare, type OwnedDocument } from './api';

interface ShareModalProps {
  document: OwnedDocument;
  onClose: () => void;
  onChanged: () => void;
}

export function ShareModal({ document, onClose, onChanged }: ShareModalProps) {
  const [shares, setShares] = useState<DocumentShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'view' | 'download'>('view');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function loadShares() {
    setLoading(true);
    try {
      const res = await api.listShares(document.id);
      setShares(res.shares);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load shares');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadShares();
  }, [document.id]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleGrant(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.grantShare(document.id, { email, permission });
      setEmail('');
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to grant access');
    } finally {
      setBusy(false);
    }
  }

  async function handlePermissionChange(share: DocumentShare, nextPermission: 'view' | 'download') {
    if (share.permission === nextPermission) return;
    setError(null);
    try {
      await api.updateSharePermission(document.id, share.user_id, nextPermission);
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update permission');
    }
  }

  async function handleRevoke(share: DocumentShare) {
    setError(null);
    try {
      await api.revokeShare(document.id, share.user_id);
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke access');
    }
  }

  async function copyShareLink(share: DocumentShare) {
    const url = `${window.location.origin}/share/${share.share_token}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(share.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="share-modal-title" style={{ margin: 0, fontSize: '1rem' }}>
              Manage Document Access
            </h3>
            <div className="muted">{document.title}</div>
          </div>
          <button type="button" className="btn btn-sm" aria-label="Close modal" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleGrant} className="form-row" style={{ marginBottom: 20 }}>
            <div className="field">
              <label htmlFor="share-email">Registered colleague email</label>
              <input
                id="share-email"
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
              />
            </div>

            <div className="field" style={{ maxWidth: 165 }}>
              <label htmlFor="share-permission">Permission</label>
              <select
                id="share-permission"
                className="select"
                value={permission}
                onChange={(e) => setPermission(e.target.value as 'view' | 'download')}
              >
                <option value="view">View only</option>
                <option value="download">Can download</option>
              </select>
            </div>

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <UserPlus size={15} />
              {busy ? 'Sharing...' : 'Grant access'}
            </button>
          </form>

          <h4 style={{ margin: '0 0 10px', fontSize: '0.84rem', color: 'var(--muted)' }}>
            Active Recipients ({shares.length})
          </h4>

          {loading ? (
            <div className="muted">Loading shares...</div>
          ) : shares.length === 0 ? (
            <div className="muted" style={{ padding: '12px 0' }}>
              Private — only you can access this document.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Recipient</th>
                    <th>Permission</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shares.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{s.name}</div>
                        <div className="muted">{s.email}</div>
                      </td>
                      <td>
                        <select
                          aria-label={`Permission for ${s.email}`}
                          className="select"
                          style={{ width: 140, padding: '5px 8px', fontSize: '0.8rem' }}
                          value={s.permission}
                          onChange={(e) =>
                            void handlePermissionChange(s, e.target.value as 'view' | 'download')
                          }
                        >
                          <option value="view">View only</option>
                          <option value="download">Can download</option>
                        </select>
                      </td>
                      <td>
                        <div className="actions-cell">
                          <button type="button" className="btn btn-sm" onClick={() => copyShareLink(s)}>
                            {copiedId === s.id ? <Check size={13} /> : <Copy size={13} />}
                            {copiedId === s.id ? 'Copied' : 'Copy link'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => handleRevoke(s)}
                          >
                            <Trash2 size={13} />
                            Revoke
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
