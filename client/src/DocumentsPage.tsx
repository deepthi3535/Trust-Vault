import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, Eye, FileLock2, History, Share2, Trash2, Upload } from 'lucide-react';
import { api, ApiError, type OwnedDocument, type SharedDocument } from './api';
import { ShareModal } from './ShareModal';
import { ViewerModal } from './ViewerModal';

interface DocumentsPageProps {
  onOpenDocAudit: (documentId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage({ onOpenDocAudit }: DocumentsPageProps) {
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [shareDoc, setShareDoc] = useState<OwnedDocument | null>(null);
  const [viewer, setViewer] = useState<{
    title: string;
    viewUrl: string;
    downloadUrl?: string;
    canDownload: boolean;
  } | null>(null);

  async function loadDocuments() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDocuments();
      setOwned(res.owned);
      setShared(res.shared);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDocuments();
  }, []);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      await api.uploadDocument(file, title);
      setFile(null);
      setTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: OwnedDocument) {
    if (!window.confirm(`Permanently delete "${doc.title}"? This revokes all shares immediately.`)) {
      return;
    }
    setError(null);
    try {
      await api.deleteDocument(doc.id);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed');
    }
  }

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="section-header">
          <div>
            <h2>Upload Confidential Document</h2>
            <div className="muted">Files are private by default and only reachable via server-authorized routes.</div>
          </div>
          <span className="badge badge-private">
            <FileLock2 size={13} />
            Private by default
          </span>
        </div>

        <form onSubmit={handleUpload} className="form-row">
          <div className="field">
            <label htmlFor="doc-title">Document title (optional)</label>
            <input
              id="doc-title"
              className="input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Q4 Board Financials"
            />
          </div>

          <div className="field">
            <label htmlFor="doc-file">File (max 15 MB)</label>
            <input
              id="doc-file"
              ref={fileInputRef}
              className="input"
              type="file"
              required
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={!file || uploading}>
            <Upload size={15} />
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="section-header">
          <h2>Owned by Me ({owned.length})</h2>
        </div>

        {loading ? (
          <div className="muted">Loading your documents...</div>
        ) : owned.length === 0 ? (
          <div className="muted">You have not uploaded any documents yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Size</th>
                  <th>Sharing</th>
                  <th>Uploaded</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {owned.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{doc.title}</div>
                      <div className="muted mono">
                        {doc.original_filename} · sha256:{doc.sha256.slice(0, 10)}
                      </div>
                    </td>
                    <td>{formatBytes(doc.size_bytes)}</td>
                    <td>
                      {doc.active_share_count === 0 ? (
                        <span className="badge badge-private">Private</span>
                      ) : (
                        <span className="badge badge-info">{doc.active_share_count} active</span>
                      )}
                    </td>
                    <td className="muted">{new Date(doc.created_at).toLocaleDateString()}</td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setViewer({
                              title: doc.title,
                              viewUrl: `/api/documents/${doc.id}/view`,
                              downloadUrl: `/api/documents/${doc.id}/download`,
                              canDownload: true,
                            })
                          }
                        >
                          <Eye size={13} />
                          View
                        </button>
                        <a
                          className="btn btn-sm"
                          href={`/api/documents/${doc.id}/download`}
                          style={{ textDecoration: 'none' }}
                        >
                          <Download size={13} />
                          Download
                        </a>
                        <button type="button" className="btn btn-sm" onClick={() => setShareDoc(doc)}>
                          <Share2 size={13} />
                          Share
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => onOpenDocAudit(doc.id)}>
                          <History size={13} />
                          Audit
                        </button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(doc)}>
                          <Trash2 size={13} />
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

      <div className="card">
        <div className="section-header">
          <h2>Shared with Me ({shared.length})</h2>
        </div>

        {loading ? (
          <div className="muted">Loading shared documents...</div>
        ) : shared.length === 0 ? (
          <div className="muted">No documents have been shared with you.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Owner</th>
                  <th>Permission</th>
                  <th>Size</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shared.map((doc) => (
                  <tr key={doc.share_id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{doc.title}</div>
                      <div className="muted mono">{doc.original_filename}</div>
                    </td>
                    <td>
                      <div>{doc.owner_name}</div>
                      <div className="muted">{doc.owner_email}</div>
                    </td>
                    <td>
                      <span className={`badge ${doc.permission === 'download' ? 'badge-download' : 'badge-view'}`}>
                        {doc.permission === 'download' ? 'Can download' : 'View only'}
                      </span>
                    </td>
                    <td>{formatBytes(doc.size_bytes)}</td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setViewer({
                              title: doc.title,
                              viewUrl: `/api/documents/${doc.id}/view`,
                              downloadUrl:
                                doc.permission === 'download' ? `/api/documents/${doc.id}/download` : undefined,
                              canDownload: doc.permission === 'download',
                            })
                          }
                        >
                          <Eye size={13} />
                          View
                        </button>
                        {doc.permission === 'download' && (
                          <a
                            className="btn btn-sm"
                            href={`/api/documents/${doc.id}/download`}
                            style={{ textDecoration: 'none' }}
                          >
                            <Download size={13} />
                            Download
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {shareDoc && (
        <ShareModal
          document={shareDoc}
          onClose={() => setShareDoc(null)}
          onChanged={() => void loadDocuments()}
        />
      )}

      {viewer && (
        <ViewerModal
          title={viewer.title}
          viewUrl={viewer.viewUrl}
          downloadUrl={viewer.downloadUrl}
          canDownload={viewer.canDownload}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}
