import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, FileUp, FolderLock, Upload, X } from 'lucide-react';
import { api, ApiError, type OwnedDocument } from './api';
import { formatBytes } from './components/DocumentViews';

interface UploadModalProps {
  onClose: () => void;
  onUploaded: (doc: OwnedDocument) => void;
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
    <div className="obs-modal-backdrop" onClick={() => !uploading && onClose()}>
      <motion.div
        className="obs-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="obs-modal-header">
          <div>
            <h3 id="upload-modal-title" style={{ margin: 0, fontSize: '1.02rem' }}>
              Upload Confidential Document
            </h3>
            <div className="obs-muted" style={{ fontSize: '0.78rem' }}>
              Max 15 MB · Private by default · Magic-byte &amp; SHA-256 verified
            </div>
          </div>
          <button
            type="button"
            className="obs-btn obs-btn-sm"
            aria-label="Close upload modal"
            disabled={uploading}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="obs-modal-body">
          {error && (
            <div className="obs-alert obs-alert-error" role="alert">
              {error}
            </div>
          )}

          {uploadedDoc ? (
            <div style={{ textAlign: 'center', padding: '18px 8px' }}>
              <CheckCircle2 size={44} color="#22C55E" />
              <h4 style={{ margin: '12px 0 6px', fontSize: '1.08rem' }}>Stored in Private Vault</h4>
              <p className="obs-muted" style={{ margin: '0 0 18px' }}>
                <strong>{uploadedDoc.title}</strong> ({formatBytes(uploadedDoc.size_bytes)}) is stored
                privately and accessible only to you.
              </p>
              <button type="button" className="obs-btn obs-btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                className={`obs-dropzone ${dragging ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => !uploading && inputRef.current?.click()}
              >
                <span className="obs-stat-icon" style={{ margin: '0 auto 10px' }}>
                  <FolderLock size={20} />
                </span>
                <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>
                  {file ? file.name : 'Drag & drop a confidential file here'}
                </div>
                <div className="obs-muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                  {file
                    ? `${formatBytes(file.size)} · ${file.type || 'Verified on server'}`
                    : 'Supported: PDF, DOCX, XLSX, PPTX, TXT, MD, CSV, JSON, PNG, JPG, GIF, WEBP (max 15 MB)'}
                </div>

                <input
                  ref={inputRef}
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
                />

                <button
                  type="button"
                  className="obs-btn obs-btn-sm"
                  style={{ marginTop: 14 }}
                  disabled={uploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    inputRef.current?.click();
                  }}
                >
                  <FileUp size={14} />
                  {file ? 'Select Another File' : 'Choose File'}
                </button>
              </div>

              <div className="obs-field">
                <label htmlFor="modal-doc-title">Document Title (optional)</label>
                <input
                  id="modal-doc-title"
                  className="obs-input"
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
                      fontWeight: 600,
                      marginBottom: 6,
                    }}
                  >
                    <span>Uploading &amp; verifying on server...</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="obs-progress-track">
                    <div className="obs-progress-fill" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="obs-btn" disabled={uploading} onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="obs-btn obs-btn-primary" disabled={!file || uploading}>
                  <Upload size={15} />
                  {uploading ? 'Uploading...' : 'Upload to Vault'}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
