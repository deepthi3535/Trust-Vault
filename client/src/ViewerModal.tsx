import { useEffect } from 'react';
import { Download, FileText, Lock, X } from 'lucide-react';

interface ViewerModalProps {
  title: string;
  mimeType: string;
  sizeBytes?: number;
  sha256?: string;
  viewUrl: string;
  downloadUrl?: string;
  canDownload: boolean;
  onClose: () => void;
}

function isInlinePreviewSupported(mimeType: string): boolean {
  const m = mimeType.split(';')[0].trim().toLowerCase();
  return (
    m === 'application/pdf' ||
    m.startsWith('image/') ||
    m.startsWith('text/') ||
    m === 'application/json' ||
    m === 'application/xml'
  );
}

export function ViewerModal({
  title,
  mimeType,
  sizeBytes,
  sha256,
  viewUrl,
  downloadUrl,
  canDownload,
  onClose,
}: ViewerModalProps) {
  const canPreviewInline = isInlinePreviewSupported(mimeType);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="viewer-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="viewer-modal-title" style={{ margin: 0, fontSize: '1rem' }}>
              {title}
            </h3>
            <div className="muted">
              {canDownload
                ? 'Authorized for view & download'
                : 'View-only mode — download strictly blocked on server'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {canDownload && downloadUrl && (
              <a className="btn btn-primary btn-sm" href={downloadUrl}>
                <Download size={14} />
                Download
              </a>
            )}
            <button type="button" className="btn btn-sm" aria-label="Close viewer" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ padding: 14, display: 'flex', flexDirection: 'column' }}>
          {canPreviewInline ? (
            <iframe title={title} src={viewUrl} className="viewer-frame" />
          ) : (
            <div
              className="card"
              style={{
                margin: 'auto',
                maxWidth: 520,
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <FileText size={36} color="#4f7dff" />
              <h4 style={{ margin: 0 }}>Binary Format Preview Restricted</h4>
              <p className="muted" style={{ margin: 0 }}>
                Browsers cannot render <span className="mono">{mimeType}</span> inline without triggering
                a local download.
              </p>
              {sha256 && (
                <div className="mono muted" style={{ wordBreak: 'break-all' }}>
                  SHA-256: {sha256}
                </div>
              )}
              {typeof sizeBytes === 'number' && (
                <div className="muted">Size: {(sizeBytes / 1024).toFixed(1)} KB</div>
              )}
              {canDownload && downloadUrl ? (
                <a className="btn btn-primary" href={downloadUrl}>
                  <Download size={15} />
                  Download File
                </a>
              ) : (
                <div className="badge badge-view">
                  <Lock size={12} />
                  View-only share — ask the owner for Download permission to open locally
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
