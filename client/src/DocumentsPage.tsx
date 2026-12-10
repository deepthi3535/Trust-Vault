import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  History,
  Info,
  LayoutGrid,
  List,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, ApiError, type OwnedDocument, type SharedDocument } from './api';
import { FloatingFileBadge3D, FloatingFolder3D } from './components/Security3D';
import { ShareModal } from './ShareModal';
import { UploadModal } from './UploadModal';
import { ViewerModal } from './ViewerModal';

interface DocumentsPageProps {
  mode: 'owned' | 'shared';
  initialSearch?: string;
  openUploadSignal?: number;
  onOpenDocAudit: (documentId: string) => void;
}

const PAGE_SIZE = 9;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage({
  mode,
  initialSearch = '',
  openUploadSignal = 0,
  onOpenDocAudit,
}: DocumentsPageProps) {
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState('all');
  const [sharingFilter, setSharingFilter] = useState('all');
  const [sort, setSort] = useState('date_desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareDoc, setShareDoc] = useState<OwnedDocument | null>(null);
  const [detailDoc, setDetailDoc] = useState<OwnedDocument | SharedDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnedDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewer, setViewer] = useState<{
    title: string;
    filename: string;
    ownerLabel: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
    viewUrl: string;
    downloadUrl?: string;
    canDownload: boolean;
    permissionLabel: 'OWNER' | 'DOWNLOAD' | 'VIEW ONLY';
  } | null>(null);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    if (openUploadSignal > 0 && mode === 'owned') {
      setUploadOpen(true);
    }
  }, [openUploadSignal, mode]);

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
      <div className="tv-page-header">
        <div>
          <h1 className="tv-page-title">{mode === 'owned' ? 'My Documents' : 'Shared With Me'}</h1>
          <p className="tv-muted" style={{ margin: '4px 0 0' }}>
            {mode === 'owned'
              ? 'Your confidential files, organized and protected.'
              : 'Documents shared with you. View and download permissions are enforced on the server.'}
          </p>
        </div>

        {mode === 'owned' && (
          <button type="button" className="tv-btn tv-btn-primary" onClick={() => setUploadOpen(true)}>
            <Upload size={15} />
            Upload Document
          </button>
        )}
      </div>

      {error && (
        <div className="tv-alert tv-alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="tv-btn tv-btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="tv-alert tv-alert-success" role="status">
          <span>{successMsg}</span>
          <button type="button" className="tv-btn tv-btn-sm" onClick={() => setSuccessMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="tv-card">
        <div className="tv-toolbar">
          <div className="tv-input-icon-wrap">
            <Search size={15} className="tv-input-icon" />
            <input
              aria-label="Search documents"
              className="tv-input"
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
            className="tv-select"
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
              className="tv-select"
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
            className="tv-select"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="size_desc">Largest first</option>
          </select>

          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className={`tv-btn tv-btn-sm ${viewMode === 'grid' ? 'tv-btn-primary' : ''}`}
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              className={`tv-btn tv-btn-sm ${viewMode === 'list' ? 'tv-btn-primary' : ''}`}
              aria-label="List view"
              onClick={() => setViewMode('list')}
            >
              <List size={14} />
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div style={{ marginBottom: 14 }}>
            <button
              type="button"
              className="tv-btn tv-btn-sm"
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
          <div className="tv-doc-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="tv-doc-card">
                <div className="tv-skeleton" style={{ height: 22, width: '60%' }} />
                <div className="tv-skeleton" style={{ height: 14, width: '80%' }} />
                <div className="tv-skeleton" style={{ height: 32 }} />
              </div>
            ))}
          </div>
        ) : activeItems.length === 0 ? (
          <div style={{ padding: '40px 16px', textAlign: 'center' }}>
            <FloatingFolder3D label={mode === 'owned' ? 'Private Vault' : 'Shared Vault'} />
            <h3 style={{ margin: '16px 0 6px', fontSize: '1.05rem' }}>
              {mode === 'owned' ? 'No confidential documents yet' : 'No documents shared with you'}
            </h3>
            <p className="tv-muted" style={{ margin: '0 0 18px' }}>
              {hasActiveFilters
                ? 'Try clearing your search or filters.'
                : mode === 'owned'
                  ? 'Upload your first encrypted file to start sharing with zero-trust controls.'
                  : 'When a colleague shares a document with your email, it will appear here.'}
            </p>
            {mode === 'owned' && !hasActiveFilters && (
              <button type="button" className="tv-btn tv-btn-primary" onClick={() => setUploadOpen(true)}>
                <Upload size={15} />
                Upload Your First Document
              </button>
            )}
          </div>
        ) : mode === 'owned' ? (
          viewMode === 'grid' ? (
            <div className="tv-doc-grid">
              {pagedOwned.map((doc) => (
                <article key={doc.id} className="tv-doc-card">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <FloatingFileBadge3D filename={doc.original_filename} mimeType={doc.mime_type} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {doc.title}
                          </div>
                          <div className="tv-muted tv-mono" style={{ fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {doc.original_filename}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                      <span className="tv-badge tv-badge-success">
                        <ShieldCheck size={11} />
                        OWNER
                      </span>
                      {doc.active_share_count === 0 ? (
                        <span className="tv-badge tv-badge-neutral">Private</span>
                      ) : (
                        <span className="tv-badge tv-badge-violet">
                          Shared ({doc.active_share_count})
                        </span>
                      )}
                    </div>

                    <div className="tv-muted" style={{ fontSize: '0.78rem', marginTop: 10 }}>
                      {formatBytes(doc.size_bytes)} · Uploaded {new Date(doc.created_at).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="tv-actions-cell">
                    <button
                      type="button"
                      className="tv-btn tv-btn-sm"
                      onClick={() =>
                        setViewer({
                          title: doc.title,
                          filename: doc.original_filename,
                          ownerLabel: 'You (Owner)',
                          mimeType: doc.mime_type,
                          sizeBytes: doc.size_bytes,
                          sha256: doc.sha256,
                          viewUrl: `/api/documents/${doc.id}/view`,
                          downloadUrl: `/api/documents/${doc.id}/download`,
                          canDownload: true,
                          permissionLabel: 'OWNER',
                        })
                      }
                    >
                      <Eye size={13} />
                      View
                    </button>
                    <a className="tv-btn tv-btn-sm" href={`/api/documents/${doc.id}/download`}>
                      <Download size={13} />
                      Download
                    </a>
                    <button type="button" className="tv-btn tv-btn-sm tv-btn-primary" onClick={() => setShareDoc(doc)}>
                      <Share2 size={13} />
                      Share
                    </button>
                    <button type="button" className="tv-btn tv-btn-sm" onClick={() => onOpenDocAudit(doc.id)}>
                      <History size={13} />
                    </button>
                    <button
                      type="button"
                      className="tv-btn tv-btn-sm"
                      aria-label={`Details for ${doc.title}`}
                      onClick={() => setDetailDoc(doc)}
                    >
                      <Info size={13} />
                    </button>
                    <button
                      type="button"
                      className="tv-btn tv-btn-sm tv-btn-danger"
                      aria-label={`Delete ${doc.title}`}
                      onClick={() => setDeleteTarget(doc)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="tv-table-wrap">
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
                  {pagedOwned.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <FloatingFileBadge3D filename={doc.original_filename} mimeType={doc.mime_type} />
                          <div>
                            <div style={{ fontWeight: 600 }}>{doc.title}</div>
                            <div className="tv-muted tv-mono">{doc.original_filename}</div>
                          </div>
                        </div>
                      </td>
                      <td>{formatBytes(doc.size_bytes)}</td>
                      <td>
                        {doc.active_share_count === 0 ? (
                          <span className="tv-badge tv-badge-neutral">Private</span>
                        ) : (
                          <span className="tv-badge tv-badge-violet">Shared ({doc.active_share_count})</span>
                        )}
                      </td>
                      <td className="tv-muted">{new Date(doc.created_at).toLocaleDateString()}</td>
                      <td>
                        <div className="tv-actions-cell">
                          <button
                            type="button"
                            className="tv-btn tv-btn-sm"
                            onClick={() =>
                              setViewer({
                                title: doc.title,
                                filename: doc.original_filename,
                                ownerLabel: 'You (Owner)',
                                mimeType: doc.mime_type,
                                sizeBytes: doc.size_bytes,
                                sha256: doc.sha256,
                                viewUrl: `/api/documents/${doc.id}/view`,
                                downloadUrl: `/api/documents/${doc.id}/download`,
                                canDownload: true,
                                permissionLabel: 'OWNER',
                              })
                            }
                          >
                            <Eye size={13} />
                            View
                          </button>
                          <a className="tv-btn tv-btn-sm" href={`/api/documents/${doc.id}/download`}>
                            <Download size={13} />
                            Download
                          </a>
                          <button type="button" className="tv-btn tv-btn-sm tv-btn-primary" onClick={() => setShareDoc(doc)}>
                            <Share2 size={13} />
                            Share
                          </button>
                          <button type="button" className="tv-btn tv-btn-sm" onClick={() => onOpenDocAudit(doc.id)}>
                            <History size={13} />
                            Audit
                          </button>
                          <button
                            type="button"
                            className="tv-btn tv-btn-sm tv-btn-danger"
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
          )
        ) : viewMode === 'grid' ? (
          <div className="tv-doc-grid">
            {pagedShared.map((doc) => (
              <article key={doc.share_id} className="tv-doc-card">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <FloatingFileBadge3D filename={doc.original_filename} mimeType={doc.mime_type} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {doc.title}
                      </div>
                      <div className="tv-muted tv-mono" style={{ fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {doc.original_filename}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                    <span className={`tv-badge ${doc.permission === 'download' ? 'tv-badge-violet' : 'tv-badge-blue'}`}>
                      {doc.permission === 'download' ? <Download size={11} /> : <Eye size={11} />}
                      {doc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY'}
                    </span>
                  </div>

                  <div className="tv-muted" style={{ fontSize: '0.78rem', marginTop: 10 }}>
                    Owner: <strong>{doc.owner_name}</strong> ({doc.owner_email})
                  </div>
                  <div className="tv-muted" style={{ fontSize: '0.76rem', marginTop: 2 }}>
                    {formatBytes(doc.size_bytes)} · Shared {new Date(doc.shared_at).toLocaleDateString()}
                  </div>
                </div>

                <div className="tv-actions-cell">
                  <button
                    type="button"
                    className="tv-btn tv-btn-sm tv-btn-primary"
                    onClick={() =>
                      setViewer({
                        title: doc.title,
                        filename: doc.original_filename,
                        ownerLabel: `${doc.owner_name} (${doc.owner_email})`,
                        mimeType: doc.mime_type,
                        sizeBytes: doc.size_bytes,
                        sha256: doc.sha256,
                        viewUrl: `/api/documents/${doc.id}/view`,
                        downloadUrl:
                          doc.permission === 'download' ? `/api/documents/${doc.id}/download` : undefined,
                        canDownload: doc.permission === 'download',
                        permissionLabel: doc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY',
                      })
                    }
                  >
                    <Eye size={13} />
                    View
                  </button>
                  {doc.permission === 'download' && (
                    <a className="tv-btn tv-btn-sm" href={`/api/documents/${doc.id}/download`}>
                      <Download size={13} />
                      Download
                    </a>
                  )}
                  <button
                    type="button"
                    className="tv-btn tv-btn-sm"
                    aria-label={`Details for ${doc.title}`}
                    onClick={() => setDetailDoc(doc)}
                  >
                    <Info size={13} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="tv-table-wrap">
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
                        <FloatingFileBadge3D filename={doc.original_filename} mimeType={doc.mime_type} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{doc.title}</div>
                          <div className="tv-muted tv-mono">{doc.original_filename}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{doc.owner_name}</div>
                      <div className="tv-muted">{doc.owner_email}</div>
                    </td>
                    <td>
                      <span className={`tv-badge ${doc.permission === 'download' ? 'tv-badge-violet' : 'tv-badge-blue'}`}>
                        {doc.permission === 'download' ? <Download size={11} /> : <Eye size={11} />}
                        {doc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY'}
                      </span>
                    </td>
                    <td>{formatBytes(doc.size_bytes)}</td>
                    <td className="tv-muted">{new Date(doc.shared_at).toLocaleDateString()}</td>
                    <td>
                      <div className="tv-actions-cell">
                        <button
                          type="button"
                          className="tv-btn tv-btn-sm tv-btn-primary"
                          onClick={() =>
                            setViewer({
                              title: doc.title,
                              filename: doc.original_filename,
                              ownerLabel: `${doc.owner_name} (${doc.owner_email})`,
                              mimeType: doc.mime_type,
                              sizeBytes: doc.size_bytes,
                              sha256: doc.sha256,
                              viewUrl: `/api/documents/${doc.id}/view`,
                              downloadUrl:
                                doc.permission === 'download' ? `/api/documents/${doc.id}/download` : undefined,
                              canDownload: doc.permission === 'download',
                              permissionLabel: doc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY',
                            })
                          }
                        >
                          <Eye size={13} />
                          View
                        </button>
                        {doc.permission === 'download' && (
                          <a className="tv-btn tv-btn-sm" href={`/api/documents/${doc.id}/download`}>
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

        {activeItems.length > PAGE_SIZE && (
          <div className="tv-pagination">
            <span className="tv-muted">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, activeItems.length)} of{' '}
              {activeItems.length}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="tv-btn tv-btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <button
                type="button"
                className="tv-btn tv-btn-sm"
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

      {uploadOpen && (
        <UploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={(doc) => {
            setSuccessMsg(`Uploaded "${doc.title}" securely (private by default).`);
            void loadDocuments();
          }}
        />
      )}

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
          filename={viewer.filename}
          ownerLabel={viewer.ownerLabel}
          mimeType={viewer.mimeType}
          sizeBytes={viewer.sizeBytes}
          sha256={viewer.sha256}
          viewUrl={viewer.viewUrl}
          downloadUrl={viewer.downloadUrl}
          canDownload={viewer.canDownload}
          permissionLabel={viewer.permissionLabel}
          onClose={() => setViewer(null)}
        />
      )}

      {detailDoc && (
        <div className="tv-modal-backdrop" onClick={() => setDetailDoc(null)}>
          <div
            className="tv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tv-modal-header">
              <h3 id="detail-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                Document Details
              </h3>
              <button type="button" className="tv-btn tv-btn-sm" onClick={() => setDetailDoc(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="tv-modal-body">
              <div className="tv-table-wrap">
                <table>
                  <tbody>
                    <tr>
                      <th>Title</th>
                      <td>{detailDoc.title}</td>
                    </tr>
                    <tr>
                      <th>Original Filename</th>
                      <td className="tv-mono">{detailDoc.original_filename}</td>
                    </tr>
                    <tr>
                      <th>Document ID</th>
                      <td className="tv-mono">{detailDoc.id}</td>
                    </tr>
                    <tr>
                      <th>MIME Type</th>
                      <td className="tv-mono">{detailDoc.mime_type}</td>
                    </tr>
                    <tr>
                      <th>Size</th>
                      <td>{formatBytes(detailDoc.size_bytes)}</td>
                    </tr>
                    <tr>
                      <th>SHA-256 Digest</th>
                      <td className="tv-mono" style={{ wordBreak: 'break-all' }}>
                        {detailDoc.sha256}
                      </td>
                    </tr>
                    <tr>
                      <th>Uploaded (UTC)</th>
                      <td className="tv-mono">{detailDoc.created_at}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="tv-modal-backdrop" onClick={() => !deleting && setDeleteTarget(null)}>
          <div
            className="tv-modal tv-modal-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tv-modal-header">
              <h3 id="delete-modal-title" style={{ margin: 0, fontSize: '1rem', color: 'var(--danger)' }}>
                Confirm Permanent Delete
              </h3>
              <button
                type="button"
                className="tv-btn tv-btn-sm"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="tv-modal-body">
              <p style={{ marginTop: 0 }}>
                Delete <strong>{deleteTarget.title}</strong>? All active shares will be revoked immediately.
                Audit log entries remain permanently preserved.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                <button
                  type="button"
                  className="tv-btn"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="tv-btn tv-btn-danger-solid"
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
