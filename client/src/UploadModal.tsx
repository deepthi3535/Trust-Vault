import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, FileUp, Upload, X } from 'lucide-react';
import { api, ApiError, type OwnedDocument } from './api';
import { FloatingFolder3D } from './components/Security3D';

interface UploadModalProps {
  onClose: () => void;
  onUploaded: (doc: OwnedDocument) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const MAX_BYTES = 15 * 1024 * 1024;

export function UploadModal({ onClose, onUploaded }: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadedDoc, setUploadedDoc] = useState<OwnedDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !uploading) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, uploading]);

  function selectFile(next: File | null) {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    if (next.size > MAX_BYTES) {
      setError('Selected file exceeds the 15 MB maximum upload limit.');
      setFile(null);
      return;
    }
    setFile(next);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    selectFile(e.dataTransfer.files?.[0] ?? null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setProgress(5);
    setError(null);

    try {
      const res = await api.uploadDocument(file, title, (pct) => setProgress(pct));
      setUploadedDoc(res.document);
      onUploaded(res.document);
    } catch (err) {
      setProgress(0);
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="tv-modal-backdrop" onClick={() => !uploading && onClose()}>
      <motion.div
        className="tv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tv-modal-header">
          <div>
            <h3 id="upload-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
              Upload Confidential Document
            </h3>
            <div className="tv-muted" style={{ fontSize: '0.8rem' }}>
              Max 15 MB · Private by default · Magic-byte & SHA-256 verified
            </div>
          </div>
          <button
            type="button"
            className="tv-btn tv-btn-sm"
            aria-label="Close upload modal"
            disabled={uploading}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="tv-modal-body">
          {error && (
            <div className="tv-alert tv-alert-error" role="alert">
              {error}
            </div>
          )}

          {uploadedDoc ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{ textAlign: 'center', padding: '18px 8px' }}
            >
              <CheckCircle2 size={46} color="#16A36A" />
              <h4 style={{ margin: '12px 0 6px', fontSize: '1.1rem' }}>Stored in Private Vault</h4>
              <p className="tv-muted" style={{ margin: '0 0 18px' }}>
                <strong>{uploadedDoc.title}</strong> ({formatBytes(uploadedDoc.size_bytes)}) is now
                encrypted and accessible only by you.
              </p>
              <button type="button" className="tv-btn tv-btn-primary" onClick={onClose}>
                Done
              </button>
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                className={`tv-dropzone ${dragging ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => !uploading && inputRef.current?.click()}
              >
                <FloatingFolder3D label={file ? 'Ready for Vault' : 'Drop Confidential File'} />

                <div style={{ marginTop: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                    {file ? file.name : 'Drag & drop your file here'}
                  </div>
                  <div className="tv-muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>
                    {file
                      ? `${formatBytes(file.size)} · ${file.type || 'Detected on server'}`
                      : 'PDF, DOCX, XLSX, PPTX, TXT, MD, CSV, JSON, PNG, JPG, GIF, WEBP (max 15 MB)'}
                  </div>
                </div>

                <input
                  ref={inputRef}
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
                />

                <button
                  type="button"
                  className="tv-btn tv-btn-sm"
                  style={{ marginTop: 12 }}
                  disabled={uploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    inputRef.current?.click();
                  }}
                >
                  <FileUp size={14} />
                  {file ? 'Select Another File' : 'Select File'}
                </button>
              </div>

              <div className="tv-field">
                <label htmlFor="modal-doc-title">Document Title (optional)</label>
                <input
                  id="modal-doc-title"
                  className="tv-input"
                  type="text"
                  disabled={uploading}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Q4 Board Financials"
                />
              </div>

              {uploading && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      marginBottom: 6,
                    }}
                  >
                    <span>Uploading & verifying integrity on server...</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="tv-progress-track">
                    <div className="tv-progress-fill" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="tv-btn" disabled={uploading} onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="tv-btn tv-btn-primary" disabled={!file || uploading}>
                  <Upload size={15} />
                  {uploading ? 'Encrypting & Uploading...' : 'Upload to Vault'}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
