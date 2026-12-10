import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { api, ApiError, type OwnedDocument, type SharedDocument } from './api';
import { DocumentCard, DocumentTable, formatBytes } from './components/DocumentViews';
import {
  ConfirmationDialog,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
} from './components/ui';
import { ShareModal } from './ShareModal';
import { UploadModal } from './UploadModal';
import { ViewerModal } from './ViewerModal';

interface DocumentsPageProps {
  mode: 'owned' | 'shared';
  initialSearch?: string;
  openUploadSignal?: number;
  onOpenDocAudit: (documentId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const PAGE_SIZE = 9;

export function DocumentsPage({
  mode,
  initialSearch = '',
  openUploadSignal = 0,
  onOpenDocAudit,
  onNotify,
}: DocumentsPageProps) {
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    try {
      await api.deleteDocument(deleteTarget.id);
      onNotify(`Deleted "${deleteTarget.title}" and revoked all active shares.`);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  }

  function openOwnedViewer(doc: OwnedDocument) {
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
    });
  }

  function openSharedViewer(doc: SharedDocument) {
    setViewer({
      title: doc.title,
      filename: doc.original_filename,
      ownerLabel: `${doc.owner_name} (${doc.owner_email})`,
      mimeType: doc.mime_type,
      sizeBytes: doc.size_bytes,
      sha256: doc.sha256,
      viewUrl: `/api/documents/${doc.id}/view`,
      downloadUrl: doc.permission === 'download' ? `/api/documents/${doc.id}/download` : undefined,
      canDownload: doc.permission === 'download',
      permissionLabel: doc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY',
    });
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
      <PageHeader
        title={mode === 'owned' ? 'My Documents' : 'Shared With Me'}
        description={
          mode === 'owned'
            ? 'Manage, organize and protect your confidential files.'
            : 'Files shared with your account. Every preview and download is verified server-side.'
        }
        actions={
          mode === 'owned' ? (
            <button type="button" className="obs-btn obs-btn-primary" onClick={() => setUploadOpen(true)}>
              <Upload size={15} />
              Upload Document
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="obs-alert obs-alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="obs-btn obs-btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="obs-card">
        <div className="obs-toolbar">
          <div className="obs-input-icon-wrap">
            <Search size={15} className="obs-input-leading" />
            <input
              aria-label="Search documents"
              className="obs-input"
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
            className="obs-select"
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
              className="obs-select"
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
            className="obs-select"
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
              className={`obs-btn obs-btn-sm ${viewMode === 'grid' ? 'obs-btn-primary' : ''}`}
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              className={`obs-btn obs-btn-sm ${viewMode === 'list' ? 'obs-btn-primary' : ''}`}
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
              className="obs-btn obs-btn-sm"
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

        <div className="obs-section-head">
          <h2>
            {mode === 'owned' ? `Owned by Me (${owned.length})` : `Shared With Me (${shared.length})`}
          </h2>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : activeItems.length === 0 ? (
          <EmptyState
            title={mode === 'owned' ? 'No owned documents found' : 'No shared documents found'}
            description={
              hasActiveFilters
                ? 'Try clearing your search or filter criteria.'
                : mode === 'owned'
                  ? 'Upload your first confidential document. Files stay private until explicitly shared.'
                  : 'When another user grants you VIEW or DOWNLOAD access, their documents will appear here.'
            }
            action={
              mode === 'owned' && !hasActiveFilters ? (
                <button
                  type="button"
                  className="obs-btn obs-btn-primary"
                  onClick={() => setUploadOpen(true)}
                >
                  <Upload size={15} />
                  Upload Document
                </button>
              ) : undefined
            }
          />
        ) : mode === 'owned' ? (
          viewMode === 'grid' ? (
            <div className="obs-doc-grid">
              {pagedOwned.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  kind="owned"
                  onView={() => openOwnedViewer(doc)}
                  onShare={() => setShareDoc(doc)}
                  onAudit={() => onOpenDocAudit(doc.id)}
                  onDetails={() => setDetailDoc(doc)}
                  onDelete={() => setDeleteTarget(doc)}
                />
              ))}
            </div>
          ) : (
            <DocumentTable
              items={pagedOwned}
              kind="owned"
              onView={(d) => openOwnedViewer(d as OwnedDocument)}
              onShare={(d) => setShareDoc(d)}
              onAudit={(id) => onOpenDocAudit(id)}
              onDetails={(d) => setDetailDoc(d)}
              onDelete={(d) => setDeleteTarget(d)}
            />
          )
        ) : viewMode === 'grid' ? (
          <div className="obs-doc-grid">
            {pagedShared.map((doc) => (
              <DocumentCard
                key={doc.share_id}
                doc={doc}
                kind="shared"
                onView={() => openSharedViewer(doc)}
                onDetails={() => setDetailDoc(doc)}
              />
            ))}
          </div>
        ) : (
          <DocumentTable
            items={pagedShared}
            kind="shared"
            onView={(d) => openSharedViewer(d as SharedDocument)}
            onDetails={(d) => setDetailDoc(d)}
          />
        )}

        {activeItems.length > PAGE_SIZE && (
          <div className="obs-pagination">
            <span className="obs-muted">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, activeItems.length)} of{' '}
              {activeItems.length}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="obs-btn obs-btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <button
                type="button"
                className="obs-btn obs-btn-sm"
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

      {/* On My Documents, also display a concise Shared With Me section if user has shared docs */}
      {mode === 'owned' && !loading && shared.length > 0 && (
        <div className="obs-card">
          <div className="obs-section-head">
            <h2>Shared With Me ({shared.length})</h2>
          </div>
          <DocumentTable
            items={shared.slice(0, 5)}
            kind="shared"
            onView={(d) => openSharedViewer(d as SharedDocument)}
            onDetails={(d) => setDetailDoc(d)}
          />
        </div>
      )}

      {uploadOpen && (
        <UploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={(doc) => {
            onNotify(`Uploaded "${doc.title}" securely (private by default).`);
            void loadDocuments();
          }}
        />
      )}

      {shareDoc && (
        <ShareModal
          document={shareDoc}
          onClose={() => setShareDoc(null)}
          onChanged={() => void loadDocuments()}
          onNotify={onNotify}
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
        <div className="obs-modal-backdrop" onClick={() => setDetailDoc(null)}>
          <div
            className="obs-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="obs-modal-header">
              <h3 id="detail-modal-title" style={{ margin: 0, fontSize: '1.02rem' }}>
                Document Security Metadata
              </h3>
              <button type="button" className="obs-btn obs-btn-sm" onClick={() => setDetailDoc(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="obs-modal-body">
              <div className="obs-table-wrap">
                <table>
                  <tbody>
                    <tr>
                      <th>Title</th>
                      <td>{detailDoc.title}</td>
                    </tr>
                    <tr>
                      <th>Original Filename</th>
                      <td className="obs-mono">{detailDoc.original_filename}</td>
                    </tr>
                    <tr>
                      <th>Document ID</th>
                      <td className="obs-mono">{detailDoc.id}</td>
                    </tr>
                    <tr>
                      <th>MIME Type</th>
                      <td className="obs-mono">{detailDoc.mime_type}</td>
                    </tr>
                    <tr>
                      <th>Size</th>
                      <td>{formatBytes(detailDoc.size_bytes)}</td>
                    </tr>
                    <tr>
                      <th>SHA-256 Digest</th>
                      <td className="obs-mono" style={{ wordBreak: 'break-all' }}>
                        {detailDoc.sha256}
                      </td>
                    </tr>
                    <tr>
                      <th>Uploaded (UTC)</th>
                      <td className="obs-mono">{detailDoc.created_at}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Confirm Permanent Delete"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.title}" permanently? All active shares will be revoked immediately, while audit entries remain preserved.`
            : ''
        }
        confirmLabel="Delete Permanently"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
