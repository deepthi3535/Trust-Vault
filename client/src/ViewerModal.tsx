import { Download, X } from 'lucide-react';

interface ViewerModalProps {
  title: string;
  viewUrl: string;
  downloadUrl?: string;
  canDownload: boolean;
  onClose: () => void;
}

export function ViewerModal({ title, viewUrl, downloadUrl, canDownload, onClose }: ViewerModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>{title}</h3>
            <div className="muted">
              {canDownload
                ? 'Authorized for view & download'
                : 'View-only mode — download blocked on server'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {canDownload && downloadUrl && (
              <a className="btn btn-primary btn-sm" href={downloadUrl} style={{ textDecoration: 'none' }}>
                <Download size={14} />
                Download
              </a>
            )}
            <button type="button" className="btn btn-sm" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="modal-body" style={{ padding: 12, display: 'flex', flexDirection: 'column' }}>
          <iframe title={title} src={viewUrl} className="viewer-frame" />
        </div>
      </div>
    </div>
  );
}
