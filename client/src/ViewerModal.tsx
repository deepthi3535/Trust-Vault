import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Download, Eye, FileText, Lock, X } from 'lucide-react';

interface ViewerModalProps {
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
  filename,
  ownerLabel,
  mimeType,
  sizeBytes,
  sha256,
  viewUrl,
  downloadUrl,
  canDownload,
  permissionLabel,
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
    <div className="obs-modal-backdrop" onClick={onClose}>
      <motion.div
        className="obs-modal obs-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="viewer-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="obs-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="obs-btn obs-btn-sm" onClick={onClose}>
              <ArrowLeft size={14} />
              Back
            </button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 id="viewer-modal-title" style={{ margin: 0, fontSize: '1rem' }}>
                  {title}
                </h3>
                <span
                  className={`obs-badge ${
                    permissionLabel === 'OWNER'
                      ? 'obs-badge-success'
                      : permissionLabel === 'DOWNLOAD'
                        ? 'obs-badge-violet'
                        : 'obs-badge-sky'
                  }`}
                >
                  {permissionLabel === 'VIEW ONLY' ? <Eye size={11} /> : <Download size={11} />}
                  {permissionLabel}
                </span>
              </div>
              <div className="obs-muted" style={{ fontSize: '0.76rem' }}>
                <span className="obs-mono">{filename}</span> · {(sizeBytes / 1024).toFixed(1)} KB · Owner:{' '}
                {ownerLabel}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {canDownload && downloadUrl && (
              <a className="obs-btn obs-btn-primary obs-btn-sm" href={downloadUrl}>
                <Download size={14} />
                Download
              </a>
            )}
            <button type="button" className="obs-btn obs-btn-sm" aria-label="Close viewer" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="obs-modal-body" style={{ padding: 14, display: 'flex', flexDirection: 'column' }}>
          {canPreviewInline ? (
            <iframe title={title} src={viewUrl} className="obs-viewer-frame" />
          ) : (
            <div
              className="obs-card"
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
              <FileText size={38} color="#8B5CF6" />
              <h4 style={{ margin: 0 }}>Binary Format Preview Restricted</h4>
              <p className="obs-muted" style={{ margin: 0 }}>
                Browsers cannot render <span className="obs-mono">{mimeType}</span> inline without
                triggering a local download.
              </p>
              <div className="obs-mono obs-muted" style={{ wordBreak: 'break-all' }}>
                SHA-256: {sha256}
              </div>
              {canDownload && downloadUrl ? (
                <a className="obs-btn obs-btn-primary" href={downloadUrl}>
                  <Download size={15} />
                  Download File
                </a>
              ) : (
                <div className="obs-badge obs-badge-sky">
                  <Lock size={12} />
                  VIEW ONLY — ask the owner for DOWNLOAD permission to save locally
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
