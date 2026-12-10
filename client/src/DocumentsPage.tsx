import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileCode,
  FileLock2,
  FileSpreadsheet,
  FileText,
  History,
  Image as ImageIcon,
  Info,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, ApiError, type OwnedDocument, type SharedDocument } from './api';
import { ShareModal } from './ShareModal';
import { ViewerModal } from './ViewerModal';

interface DocumentsPageProps {
  mode: 'owned' | 'shared';
  onOpenDocAudit: (documentId: string) => void;
}

const PAGE_SIZE = 8;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getExtension(filename: string): string {
  const parts = filename.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'FILE';
}

function FileTypeIcon({ mimeType }: { mimeType: string }) {
  const m = mimeType.toLowerCase();
  if (m.startsWith('image/')) return <ImageIcon size={18} color="#0284c7" />;
  if (m.includes('spreadsheet') || m.includes('excel') || m === 'text/csv') {
    return <FileSpreadsheet size={18} color="#059669" />;
  }
  if (m === 'application/json' || m === 'text/html' || m === 'application/xml') {
    return <FileCode size={18} color="#d97706" />;
  }
  return <FileText size={18} color="#4f46e5" />;
}

export function DocumentsPage({ mode, onOpenDocAudit }: DocumentsPageProps) {
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sharingFilter, setSharingFilter] = useState('all');
  const [sort, setSort] = useState('date_desc');
  const [page, setPage] = useState(1);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [shareDoc, setShareDoc] = useState<OwnedDocument | null>(null);
  const [detailDoc, setDetailDoc] = useState<OwnedDocument | SharedDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnedDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewer, setViewer] = useState<{
    title: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
    viewUrl: string;
    downloadUrl?: string;
    canDownload: boolean;
  } | null>(null);

  async function loadDocuments() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDocuments({
        search: search || undefined,
        type: typeFilter,
        sharing: mode === 'owned' ? sharingFilter : 'all',
        sort,
      });
      setOwned(res.owned);
      setShared(res.shared);
      setPage(1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDocuments();
  }, [mode, search, typeFilter, sharingFilter, sort]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.uploadDocument(file, title);
      setFile(null);
      setTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessMsg(`Uploaded "${res.document.title}" securely (private by default).`);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await api.deleteDocument(deleteTarget.id);
      setSuccessMsg(`Deleted "${deleteTarget.title}" and revoked all active shares.`);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed');
    } finally {
      setDeleting(false);
    }
  }

  const activeItems = mode === 'owned' ? owned : shared;
  const totalPages = Math.max(1, Math.ceil(activeItems.length / PAGE_SIZE));
  const pagedOwned = useMemo(
    () => owned.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [owned, page]
  );
  const pagedShared = useMemo(
    () => shared.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [shared, page]
  );

  const hasActiveFilters = Boolean(search || typeFilter !== 'all' || sharingFilter !== 'all');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{mode === 'owned' ? 'My Documents' : 'Shared with Me'}</h1>
          <p className="page-subtitle">
            {mode === 'owned'
              ? 'Upload confidential files, manage recipient permissions, and revoke access instantly.'
              : 'Documents colleagues shared with you. Every view and download is verified on the server.'}
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="alert alert-success" role="status">
          <span>{successMsg}</span>
          <button type="button" className="btn btn-sm" onClick={() => setSuccessMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      {mode === 'owned' && (
        <div className="card">
          <div className="section-header">
            <div>
              <h2>Upload Confidential Document</h2>
              <div className="muted">
                Max 15 MB · Stored privately in DB · Magic-byte & extension verified
              </div>
            </div>
            <span className="badge badge-info">
              <FileLock2 size={13} />
              Private by default
            </span>
          </div>

          <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              className={`upload-dropzone ${dragging ? 'dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="stat-icon" style={{ background: '#e0e7ff', color: '#4f46e5' }}>
                  <Upload size={20} />
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                    {file ? file.name : 'Click to choose a file or drag and drop here'}
                  </div>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    {file
                      ? `${formatBytes(file.size)} · Ready to encrypt and store`
                      : 'Supports PDF, DOCX, XLSX, PPTX, TXT, MD, CSV, JSON, PNG, JPG, GIF, WEBP'}
                  </div>
                </div>
              </div>
              <input
                id="doc-file"
                ref={fileInputRef}
                type="file"
                style={{ display: 'none' }}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                {file ? 'Change File' : 'Browse File'}
              </button>
            </div>

            <div className="form-row">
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
              <button type="submit" className="btn btn-primary" disabled={!file || uploading}>
                <Upload size={15} />
                {uploading ? 'Uploading...' : 'Upload to Vault'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <div className="input-with-icon">
            <Search size={15} className="input-leading-icon" />
            <input
              aria-label="Search documents"
              className="input"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'owned'
                  ? 'Search by title or filename...'
                  : 'Search by title, filename, or owner...'
              }
            />
          </div>

          <select
            aria-label="Filter by file type"
            className="select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">All file types</option>
            <option value="pdf">PDF</option>
            <option value="image">Images</option>
            <option value="text">Text / CSV / JSON</option>
            <option value="office">Office (DOCX / XLSX / PPTX)</option>
          </select>

          {mode === 'owned' ? (
            <select
              aria-label="Filter by sharing status"
              className="select"
              value={sharingFilter}
              onChange={(e) => setSharingFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="private">Private only</option>
              <option value="shared">Shared only</option>
            </select>
          ) : (
            <div />
          )}

          <select
            aria-label="Sort documents"
            className="select"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="size_desc">Largest first</option>
          </select>
        </div>

        {hasActiveFilters && (
          <div style={{ marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearch('');
                setTypeFilter('all');
                setSharingFilter('all');
              }}
            >
              <X size={13} />
              Clear active filters
            </button>
          </div>
        )}

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0' }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 44 }} />
            ))}
          </div>
        ) : activeItems.length === 0 ? (
          <div style={{ padding: '32px 0', textAlign: 'center' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              {mode === 'owned' ? 'No owned documents found' : 'No shared documents found'}
            </div>
            <div className="muted">
              {hasActiveFilters
                ? 'Try clearing your search or filters.'
                : mode === 'owned'
                  ? 'Upload your first confidential document above.'
                  : 'Documents shared with your email will appear here.'}
            </div>
          </div>
        ) : mode === 'owned' ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Type</th>
                  <th>Size</th>
                  <th>Sharing</th>
                  <th>Uploaded</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedOwned.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <FileTypeIcon mimeType={doc.mime_type} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{doc.title}</div>
                          <div className="muted mono">{doc.original_filename}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-sky">{getExtension(doc.original_filename)}</span>
                    </td>
                    <td>{formatBytes(doc.size_bytes)}</td>
                    <td>
                      {doc.active_share_count === 0 ? (
                        <span className="badge badge-private">Private</span>
                      ) : (
                        <span className="badge badge-info">Shared ({doc.active_share_count})</span>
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
                              mimeType: doc.mime_type,
                              sizeBytes: doc.size_bytes,
                              sha256: doc.sha256,
                              viewUrl: `/api/documents/${doc.id}/view`,
                              downloadUrl: `/api/documents/${doc.id}/download`,
                              canDownload: true,
                            })
                          }
                        >
                          <Eye size={13} />
                          View
                        </button>
                        <a className="btn btn-sm" href={`/api/documents/${doc.id}/download`}>
                          <Download size={13} />
                          Download
                        </a>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => setShareDoc(doc)}
                        >
                          <Share2 size={13} />
                          Share
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => onOpenDocAudit(doc.id)}>
                          <History size={13} />
                          Audit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          aria-label={`Details for ${doc.title}`}
                          onClick={() => setDetailDoc(doc)}
                        >
                          <Info size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          aria-label={`Delete ${doc.title}`}
                          onClick={() => setDeleteTarget(doc)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Owner</th>
                  <th>Permission</th>
                  <th>Size</th>
                  <th>Shared</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedShared.map((doc) => (
                  <tr key={doc.share_id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <FileTypeIcon mimeType={doc.mime_type} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{doc.title}</div>
                          <div className="muted mono">{doc.original_filename}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{doc.owner_name}</div>
                      <div className="muted">{doc.owner_email}</div>
                    </td>
                    <td>
                      <span className={`badge ${doc.permission === 'download' ? 'badge-download' : 'badge-view'}`}>
                        {doc.permission === 'download' ? 'Can download' : 'View only'}
                      </span>
                    </td>
                    <td>{formatBytes(doc.size_bytes)}</td>
                    <td className="muted">{new Date(doc.shared_at).toLocaleDateString()}</td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            setViewer({
                              title: doc.title,
                              mimeType: doc.mime_type,
                              sizeBytes: doc.size_bytes,
                              sha256: doc.sha256,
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
                          <a className="btn btn-sm" href={`/api/documents/${doc.id}/download`}>
                            <Download size={13} />
                            Download
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          aria-label={`Details for ${doc.title}`}
                          onClick={() => setDetailDoc(doc)}
                        >
                          <Info size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeItems.length > PAGE_SIZE && (
          <div className="pagination">
            <span className="muted">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, activeItems.length)} of{' '}
              {activeItems.length}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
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
          mimeType={viewer.mimeType}
          sizeBytes={viewer.sizeBytes}
          sha256={viewer.sha256}
          viewUrl={viewer.viewUrl}
          downloadUrl={viewer.downloadUrl}
          canDownload={viewer.canDownload}
          onClose={() => setViewer(null)}
        />
      )}

      {detailDoc && (
        <div className="modal-backdrop" onClick={() => setDetailDoc(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="detail-modal-title" style={{ margin: 0, fontSize: '1rem' }}>
                Document Details
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setDetailDoc(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="table-wrap">
                <table>
                  <tbody>
                    <tr>
                      <th>Title</th>
                      <td>{detailDoc.title}</td>
                    </tr>
                    <tr>
                      <th>Original Filename</th>
                      <td className="mono">{detailDoc.original_filename}</td>
                    </tr>
                    <tr>
                      <th>Document ID</th>
                      <td className="mono">{detailDoc.id}</td>
                    </tr>
                    <tr>
                      <th>MIME Type</th>
                      <td className="mono">{detailDoc.mime_type}</td>
                    </tr>
                    <tr>
                      <th>Size</th>
                      <td>{formatBytes(detailDoc.size_bytes)}</td>
                    </tr>
                    <tr>
                      <th>SHA-256 Digest</th>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>
                        {detailDoc.sha256}
                      </td>
                    </tr>
                    <tr>
                      <th>Uploaded (UTC)</th>
                      <td className="mono">{detailDoc.created_at}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => !deleting && setDeleteTarget(null)}>
          <div
            className="modal modal-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="delete-modal-title" style={{ margin: 0, fontSize: '1rem', color: '#dc2626' }}>
                Confirm Permanent Delete
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ marginTop: 0 }}>
                Delete <strong>{deleteTarget.title}</strong>? All active shares will be revoked immediately.
                Audit log entries remain permanently preserved.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                <button
                  type="button"
                  className="btn"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger-solid"
                  disabled={deleting}
                  onClick={() => void confirmDelete()}
                >
                  <Trash2 size={14} />
                  {deleting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
