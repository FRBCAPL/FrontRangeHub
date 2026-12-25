import React from 'react';
import DraggableModal from '@shared/components/modal/modal/DraggableModal';

export default function LoanConfirmModal({ open, title, message, confirmLabel, onConfirm, onClose, busy }) {
  return (
    <DraggableModal open={open} onClose={onClose} title={title} maxWidth="440px" borderColor="#f59e0b" glowColor="#f59e0b">
      <div className="lt-modal-body">
        <p className="lt-confirm-text">{message}</p>
        <div className="lt-modal-actions">
          <button type="button" className="lt-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="lt-btn lt-btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </DraggableModal>
  );
}
