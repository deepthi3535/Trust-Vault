import {
  Download,
  Eye,
  History,
  Info,
  Lock,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { OwnedDocument, SharedDocument } from '../api';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase().slice(0, 4) : 'FILE';
}

export function DocumentCard({
  doc,
  kind,
  onView,
  onShare,
  onAudit,
  onDetails,
  onDelete,
}: {
  doc: OwnedDocument | SharedDocument;
  kind: 'owned' | 'shared';
  onView: () => void;
  onShare?: () => void;
  onAudit?: () => void;
  onDetails: () => void;
  onDelete?: () => void;
}) {
  const isOwned = kind === 'owned';
  const ownedDoc = doc as OwnedDocument;
  const sharedDoc = doc as SharedDocument;
  const canDownload = isOwned || sharedDoc.permission === 'download';

  return (
    <article className="obs-doc-card">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="obs-file-icon-box">{getFileExtension(doc.original_filename)}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontWeight: 600,
                fontSize: '0.94rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {doc.title}
            </div>
            <div
              className="obs-muted obs-mono"
              style={{
                fontSize: '0.73rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {doc.original_filename}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
          {isOwned ? (
            <>
              <span className="obs-badge obs-badge-success">
                <ShieldCheck size={11} />
                OWNER
              </span>
              {ownedDoc.active_share_count === 0 ? (
                <span className="obs-badge obs-badge-neutral">
                  <Lock size={11} />
                  Private
                </span>
              ) : (
                <span className="obs-badge obs-badge-violet">
                  Shared ({ownedDoc.active_share_count})
                </span>
              )}
            </>
          ) : (
            <span
              className={`obs-badge ${
                sharedDoc.permission === 'download' ? 'obs-badge-violet' : 'obs-badge-sky'
              }`}
            >
              {sharedDoc.permission === 'download' ? <Download size={11} /> : <Eye size={11} />}
              {sharedDoc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY'}
            </span>
          )}
        </div>

        <div className="obs-muted" style={{ fontSize: '0.78rem', marginTop: 10 }}>
          {isOwned
            ? `${formatBytes(doc.size_bytes)} · Uploaded ${new Date(doc.created_at).toLocaleDateString()}`
            : `Owner: ${sharedDoc.owner_name} (${sharedDoc.owner_email})`}
        </div>
        {!isOwned && (
          <div className="obs-muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>
            {formatBytes(doc.size_bytes)} · Shared {new Date(sharedDoc.shared_at).toLocaleDateString()}
          </div>
        )}
      </div>

      <div className="obs-actions-cell">
        <button
          type="button"
          className={`obs-btn obs-btn-sm ${isOwned ? '' : 'obs-btn-primary'}`}
          onClick={onView}
        >
          <Eye size={13} />
          Preview
        </button>

        {canDownload && (
          <a className="obs-btn obs-btn-sm" href={`/api/documents/${doc.id}/download`}>
            <Download size={13} />
            Download
          </a>
        )}

        {isOwned && onShare && (
          <button type="button" className="obs-btn obs-btn-sm obs-btn-primary" onClick={onShare}>
            <Share2 size={13} />
            Share
          </button>
        )}

        {isOwned && onAudit && (
          <button
            type="button"
            className="obs-btn obs-btn-sm"
            aria-label={`Audit log for ${doc.title}`}
            onClick={onAudit}
          >
            <History size={13} />
          </button>
        )}

        <button
          type="button"
          className="obs-btn obs-btn-sm"
          aria-label={`Details for ${doc.title}`}
          onClick={onDetails}
        >
          <Info size={13} />
        </button>

        {isOwned && onDelete && (
          <button
            type="button"
            className="obs-btn obs-btn-sm obs-btn-danger"
            aria-label={`Delete ${doc.title}`}
            onClick={onDelete}
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </article>
  );
}

export function DocumentTable({
  items,
  kind,
  onView,
  onShare,
  onAudit,
  onDetails,
  onDelete,
}: {
  items: Array<OwnedDocument | SharedDocument>;
  kind: 'owned' | 'shared';
  onView: (doc: OwnedDocument | SharedDocument) => void;
  onShare?: (doc: OwnedDocument) => void;
  onAudit?: (docId: string) => void;
  onDetails: (doc: OwnedDocument | SharedDocument) => void;
  onDelete?: (doc: OwnedDocument) => void;
}) {
  const isOwned = kind === 'owned';

  return (
    <div className="obs-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Document</th>
            <th>{isOwned ? 'Sharing' : 'Owner'}</th>
            <th>Permission</th>
            <th>Size</th>
            <th>{isOwned ? 'Uploaded' : 'Shared'}</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const ownedDoc = item as OwnedDocument;
            const sharedDoc = item as SharedDocument;
            const canDownload = isOwned || sharedDoc.permission === 'download';

            return (
              <tr key={isOwned ? ownedDoc.id : sharedDoc.share_id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="obs-file-icon-box" style={{ width: 34, height: 38 }}>
                      {getFileExtension(item.original_filename)}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600 }}>{item.title}</div>
                      <div className="obs-muted obs-mono">{item.original_filename}</div>
                    </div>
                  </div>
                </td>
                <td>
                  {isOwned ? (
                    ownedDoc.active_share_count === 0 ? (
                      <span className="obs-badge obs-badge-neutral">Private</span>
                    ) : (
                      <span className="obs-badge obs-badge-violet">
                        Shared ({ownedDoc.active_share_count})
                      </span>
                    )
                  ) : (
                    <div>
                      <div style={{ fontWeight: 500 }}>{sharedDoc.owner_name}</div>
                      <div className="obs-muted">{sharedDoc.owner_email}</div>
                    </div>
                  )}
                </td>
                <td>
                  {isOwned ? (
                    <span className="obs-badge obs-badge-success">OWNER</span>
                  ) : (
                    <span
                      className={`obs-badge ${
                        sharedDoc.permission === 'download' ? 'obs-badge-violet' : 'obs-badge-sky'
                      }`}
                    >
                      {sharedDoc.permission === 'download' ? 'DOWNLOAD' : 'VIEW ONLY'}
                    </span>
                  )}
                </td>
                <td>{formatBytes(item.size_bytes)}</td>
                <td className="obs-muted">
                  {new Date(isOwned ? ownedDoc.created_at : sharedDoc.shared_at).toLocaleDateString()}
                </td>
                <td>
                  <div className="obs-actions-cell">
                    <button
                      type="button"
                      className="obs-btn obs-btn-sm"
                      onClick={() => onView(item)}
                    >
                      <Eye size={13} />
                      Preview
                    </button>
                    {canDownload && (
                      <a className="obs-btn obs-btn-sm" href={`/api/documents/${item.id}/download`}>
                        <Download size={13} />
                        Download
                      </a>
                    )}
                    {isOwned && onShare && (
                      <button
                        type="button"
                        className="obs-btn obs-btn-sm obs-btn-primary"
                        onClick={() => onShare(ownedDoc)}
                      >
                        <Share2 size={13} />
                        Share
                      </button>
                    )}
                    {isOwned && onAudit && (
                      <button
                        type="button"
                        className="obs-btn obs-btn-sm"
                        onClick={() => onAudit(item.id)}
                      >
                        <History size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="obs-btn obs-btn-sm"
                      aria-label={`Details for ${item.title}`}
                      onClick={() => onDetails(item)}
                    >
                      <Info size={13} />
                    </button>
                    {isOwned && onDelete && (
                      <button
                        type="button"
                        className="obs-btn obs-btn-sm obs-btn-danger"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => onDelete(ownedDoc)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
