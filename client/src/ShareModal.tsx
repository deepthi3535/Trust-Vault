import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Download, Eye, Trash2, UserPlus, X } from 'lucide-react';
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
  const [confirmRevokeShare, setConfirmRevokeShare] = useState<DocumentShare | null>(null);
  const [revoking, setRevoking] = useState(false);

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
      if (e.key === 'Escape' && !revoking) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, revoking]);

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

  async function executeRevoke() {
    if (!confirmRevokeShare) return;
    setRevoking(true);
    setError(null);
    try {
      await api.revokeShare(document.id, confirmRevokeShare.user_id);
      setConfirmRevokeShare(null);
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke access');
    } finally {
      setRevoking(false);
    }
  }

  async function copyShareLink(share: DocumentShare) {
    const url = `${window.location.origin}/share/${share.share_token}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(share.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="tv-modal-backdrop" onClick={() => !revoking && onClose()}>
      <motion.div
        className="tv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tv-modal-header">
          <div>
            <h3 id="share-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
              Share Document Access
            </h3>
            <div className="tv-muted" style={{ fontSize: '0.82rem' }}>
              {document.title} · <span className="tv-mono">{document.original_filename}</span>
            </div>
          </div>
          <button type="button" className="tv-btn tv-btn-sm" aria-label="Close modal" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="tv-modal-body">
          {error && (
            <div className="tv-alert tv-alert-error" role="alert">
              {error}
            </div>
          )}

          {confirmRevokeShare ? (
            <div className="tv-card" style={{ borderColor: '#fac4cd', background: '#fff8f9' }}>
              <h4 style={{ margin: '0 0 8px', color: 'var(--danger)' }}>Confirm Access Revocation</h4>
              <p className="tv-muted" style={{ margin: '0 0 16px' }}>
                Immediately revoke <strong>{confirmRevokeShare.email}</strong>? Their document ID
                access and share link will stop working right away.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="tv-btn tv-btn-sm"
                  disabled={revoking}
                  onClick={() => setConfirmRevokeShare(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="tv-btn tv-btn-sm tv-btn-danger-solid"
                  disabled={revoking}
                  onClick={() => void executeRevoke()}
                >
                  <Trash2 size={13} />
                  {revoking ? 'Revoking...' : 'Confirm Revoke'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <form onSubmit={handleGrant} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 22 }}>
                <div className="tv-field">
                  <label htmlFor="share-email">Registered Colleague Email</label>
                  <input
                    id="share-email"
                    className="tv-input"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="colleague@company.com"
                  />
                </div>

                <div className="tv-perm-grid">
                  <button
                    type="button"
                    className={`tv-perm-card ${permission === 'view' ? 'selected-view' : ''}`}
                    onClick={() => setPermission('view')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#1f6feb' }}>
                      <Eye size={16} />
                      VIEW Permission
                    </div>
                    <div className="tv-muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                      Recipient can preview inline. Direct downloads are blocked on the server.
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`tv-perm-card ${permission === 'download' ? 'selected-download' : ''}`}
                    onClick={() => setPermission('download')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--violet)' }}>
                      <Download size={16} />
                      DOWNLOAD Permission
                    </div>
                    <div className="tv-muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                      Recipient can both preview inline and download the original file.
                    </div>
                  </button>
                </div>

                <div>
                  <button type="submit" className="tv-btn tv-btn-primary" disabled={busy}>
                    <UserPlus size={15} />
                    {busy ? 'Granting Access...' : 'Share Document'}
                  </button>
                </div>
              </form>

              <h4 style={{ margin: '0 0 10px', fontSize: '0.84rem', color: 'var(--muted)' }}>
                Active Shared Users ({shares.length})
              </h4>

              {loading ? (
                <div className="tv-muted">Loading shares...</div>
              ) : shares.length === 0 ? (
                <div className="tv-muted" style={{ padding: '12px 0' }}>
                  Private — only you can access this document.
                </div>
              ) : (
                <div className="tv-table-wrap">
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
                            <div style={{ fontWeight: 600 }}>{s.name}</div>
                            <div className="tv-muted">{s.email}</div>
                          </td>
                          <td>
                            <select
                              aria-label={`Permission for ${s.email}`}
                              className="tv-select"
                              style={{ width: 145, padding: '5px 8px', fontSize: '0.8rem' }}
                              value={s.permission}
                              onChange={(e) =>
                                void handlePermissionChange(s, e.target.value as 'view' | 'download')
                              }
                            >
                              <option value="view">VIEW ONLY</option>
                              <option value="download">DOWNLOAD</option>
                            </select>
                          </td>
                          <td>
                            <div className="tv-actions-cell">
                              <button
                                type="button"
                                className="tv-btn tv-btn-sm"
                                onClick={() => copyShareLink(s)}
                              >
                                {copiedId === s.id ? <Check size={13} /> : <Copy size={13} />}
                                {copiedId === s.id ? 'Copied' : 'Copy link'}
                              </button>
                              <button
                                type="button"
                                className="tv-btn tv-btn-sm tv-btn-danger"
                                onClick={() => setConfirmRevokeShare(s)}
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
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
