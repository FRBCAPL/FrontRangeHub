import React, { useEffect, useState } from 'react';
import DraggableModal from '@shared/components/modal/modal/DraggableModal';
import { PAYMENT_METHODS, todayIso } from '../../utils/loanMath.js';

export default function PaymentFormModal({ open, loan, payment, onSave, onClose, busy }) {
  const [form, setForm] = useState({
    paid_on: todayIso(),
    amount: '',
    principal_amount: '',
    interest_amount: '',
    method: 'transfer',
    notes: '',
    apply_to_balance: true,
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (payment) {
      setForm({
        paid_on: payment.paid_on || todayIso(),
        amount: payment.amount ?? '',
        principal_amount: payment.principal_amount ?? '',
        interest_amount: payment.interest_amount ?? '',
        method: payment.method || 'transfer',
        notes: payment.notes || '',
        apply_to_balance: false,
      });
    } else {
      setForm({
        paid_on: todayIso(),
        amount: loan?.payment_amount ?? '',
        principal_amount: '',
        interest_amount: '',
        method: 'transfer',
        notes: '',
        apply_to_balance: true,
      });
    }
  }, [open, loan, payment]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) {
      setError('Enter the payment amount.');
      return;
    }
    setError('');
    try {
      await onSave({
        ...payment,
        loan_id: loan.id,
        ...form,
      });
    } catch (err) {
      setError(err.message || 'Could not save the payment.');
    }
  };

  return (
    <DraggableModal
      open={open}
      onClose={onClose}
      title={payment ? 'Edit payment' : `Record payment · ${loan?.name || 'Loan'}`}
      maxWidth="520px"
      borderColor="#34d399"
      glowColor="#34d399"
    >
      <form className="lt-modal-body" onSubmit={handleSubmit}>
        {error ? <p className="lt-error">{error}</p> : null}
        <div className="lt-field-row">
          <label className="lt-field">
            <span>Date paid</span>
            <input type="date" value={form.paid_on} onChange={(e) => setField('paid_on', e.target.value)} />
          </label>
          <label className="lt-field">
            <span>Amount</span>
            <input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setField('amount', e.target.value)} />
          </label>
        </div>
        <div className="lt-field-row">
          <label className="lt-field">
            <span>To principal</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.principal_amount}
              onChange={(e) => setField('principal_amount', e.target.value)}
              placeholder="Same as amount"
            />
          </label>
          <label className="lt-field">
            <span>To interest</span>
            <input type="number" min="0" step="0.01" value={form.interest_amount} onChange={(e) => setField('interest_amount', e.target.value)} />
          </label>
        </div>
        <label className="lt-field">
          <span>How you paid</span>
          <select value={form.method} onChange={(e) => setField('method', e.target.value)}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </label>
        <label className="lt-field">
          <span>Notes</span>
          <textarea rows="2" value={form.notes} onChange={(e) => setField('notes', e.target.value)} placeholder="Confirmation number, who you paid…" />
        </label>
        {!payment ? (
          <label className="lt-check">
            <input
              type="checkbox"
              checked={form.apply_to_balance}
              onChange={(e) => setField('apply_to_balance', e.target.checked)}
            />
            Subtract the principal from what you still owe
          </label>
        ) : (
          <p className="lt-help">Editing a payment does not change the remaining balance. Adjust “Still owed” on the loan if needed.</p>
        )}
        <div className="lt-modal-actions">
          <button type="button" className="lt-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="lt-btn lt-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save payment'}</button>
        </div>
      </form>
    </DraggableModal>
  );
}
