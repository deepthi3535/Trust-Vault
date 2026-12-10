import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  FolderLock,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuditVerification } from '../api';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="obs-page-header">
      <div>
        <h1 className="obs-page-title">{title}</h1>
        <p className="obs-page-desc">{description}</p>
      </div>
      {actions && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: number | string;
  sub?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="obs-stat-card">
      <div>
        <div className="obs-stat-label">{label}</div>
        <div className="obs-stat-value">{value}</div>
        {sub && <div className="obs-stat-sub">{sub}</div>}
      </div>
      {icon && <span className="obs-stat-icon">{icon}</span>}
    </div>
  );
}

export function SecurityStatus({
  verification,
  action,
}: {
  verification: AuditVerification;
  action?: ReactNode;
}) {
  return (
    <div
      className="obs-card"
      role="status"
      style={{
        marginBottom: 20,
        borderColor: verification.valid ? 'rgba(34, 197, 94, 0.28)' : 'rgba(239, 68, 68, 0.42)',
        background: verification.valid
          ? 'linear-gradient(135deg, rgba(21,26,39,0.98) 0%, rgba(34,197,94,0.06) 100%)'
          : 'linear-gradient(135deg, rgba(21,26,39,0.98) 0%, rgba(239,68,68,0.09) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span
          className="obs-stat-icon"
          style={{
            width: 44,
            height: 44,
            background: verification.valid ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
            borderColor: verification.valid ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)',
            color: verification.valid ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {verification.valid ? <ShieldCheck size={22} /> : <ShieldAlert size={22} />}
        </span>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.98rem' }}>
              {verification.valid
                ? verification.totalEntries === 0
                  ? 'Audit Chain Initialized (0 entries)'
                  : 'SHA-256 Audit Chain Verified'
                : `Compromised Audit Chain at #${verification.brokenAtSeq}`}
            </strong>
            <span className={`obs-badge ${verification.valid ? 'obs-badge-success' : 'obs-badge-danger'}`}>
              {verification.valid ? 'VERIFIED' : 'COMPROMISED'}
            </span>
          </div>
          <div className="obs-muted" style={{ marginTop: 3 }}>
            {verification.valid ? (
              <>
                {verification.totalEntries} contiguous entries · Head{' '}
                <span className="obs-mono">{verification.headHash.slice(0, 18)}...</span>
              </>
            ) : (
              verification.reason
            )}
          </div>
        </div>
      </div>

      {action}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div style={{ padding: '42px 16px', textAlign: 'center' }}>
      <span
        className="obs-stat-icon"
        style={{ width: 52, height: 52, margin: '0 auto 14px', borderRadius: 14 }}
      >
        {icon ?? <FolderLock size={24} />}
      </span>
      <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem' }}>{title}</h3>
      <p className="obs-muted" style={{ margin: '0 auto 18px', maxWidth: 420 }}>
        {description}
      </p>
      {action}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="obs-skeleton" style={{ height: 42 }} />
      ))}
    </div>
  );
}

export function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  return (
    <div className="obs-modal-backdrop" onClick={() => !busy && onCancel()}>
      <motion.div
        className="obs-modal obs-modal-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="obs-confirm-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="obs-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} color="#EF4444" />
            <h3 id="obs-confirm-title" style={{ margin: 0, fontSize: '1rem' }}>
              {title}
            </h3>
          </div>
          <button
            type="button"
            className="obs-btn obs-btn-sm"
            disabled={busy}
            aria-label="Close confirmation dialog"
            onClick={onCancel}
          >
            <X size={14} />
          </button>
        </div>
        <div className="obs-modal-body">
          <p className="obs-muted" style={{ marginTop: 0, color: '#cbd5e1' }}>
            {description}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button type="button" className="obs-btn" disabled={busy} onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="obs-btn obs-btn-danger-solid"
              disabled={busy}
              onClick={onConfirm}
            >
              {busy ? 'Processing...' : confirmLabel}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function ToastNotification({
  message,
  tone = 'success',
  onClose,
}: {
  message: string | null;
  tone?: 'success' | 'error';
  onClose: () => void;
}) {
  return (
    <div className="obs-toast-wrap" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`obs-alert ${tone === 'success' ? 'obs-alert-success' : 'obs-alert-error'}`}
            style={{ marginBottom: 0, boxShadow: 'var(--shadow-lg)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {tone === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{message}</span>
            </div>
            <button
              type="button"
              className="obs-btn obs-btn-sm"
              aria-label="Dismiss notification"
              onClick={onClose}
            >
              <X size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
