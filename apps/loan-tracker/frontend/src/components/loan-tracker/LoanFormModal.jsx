import React, { useEffect, useState } from 'react';
import DraggableModal from '@shared/components/modal/modal/DraggableModal';
import { todayIso } from '../../utils/loanMath.js';

const emptyForm = {
  name: '',
  lender: '',
  original_amount: '',
  current_balance: '',
  interest_rate: '',
  payment_amount: '',
  due_day: '',
  start_date: todayIso(),
  notes: '',
  status: 'active',
};

export default function LoanFormModal({ open, loan, onSave, onClose, busy }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (loan) {
      setForm({
        name: loan.name || '',
        lender: loan.lender || '',
        original_amount: loan.original_amount ?? '',
        current_balance: loan.current_balance ?? '',
        interest_rate: loan.interest_rate ?? '',
        payment_amount: loan.payment_amount ?? '',
        due_day: loan.due_day ?? '',
        start_date: loan.start_date || '',
        notes: loan.notes || '',
        status: loan.status || 'active',
      });
    } else {
      setForm({ ...emptyForm, start_date: todayIso() });
    }
  }, [open, loan]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Give this loan a name.');
      return;
    }
    if (form.original_amount === '' || Number(form.original_amount) < 0) {
      setError('Enter the original loan amount.');
      return;
    }
    setError('');
    try {
      await onSave({
        ...loan,
        ...form,
        current_balance: form.current_balance === '' ? form.original_amount : form.current_balance,
      });
    } catch (err) {
      setError(err.message || 'Could not save the loan.');
    }
  };

  return (
    <DraggableModal
      open={open}
      onClose={onClose}
      title={loan ? 'Edit loan' : 'Add a loan'}
      maxWidth="560px"
      borderColor="#38bdf8"
      glowColor="#38bdf8"
    >
      <form className="lt-modal-body" onSubmit={handleSubmit}>
        {error ? <p className="lt-error">{error}</p> : null}
        <label className="lt-field">
          <span>Loan name</span>
          <input value={form.name} onChange={(e) => setField('name', e.target.value)} placeholder="Truck, credit union, family…" />
        </label>
        <label className="lt-field">
          <span>Lender</span>
          <input value={form.lender} onChange={(e) => setField('lender', e.target.value)} placeholder="Who you pay" />
        </label>
        <div className="lt-field-row">
          <label className="lt-field">
            <span>Original amount</span>
            <input type="number" min="0" step="0.01" value={form.original_amount} onChange={(e) => setField('original_amount', e.target.value)} />
          </label>
          <label className="lt-field">
            <span>Still owed</span>
            <input type="number" min="0" step="0.01" value={form.current_balance} onChange={(e) => setField('current_balance', e.target.value)} placeholder="Same as original" />
          </label>
        </div>
        <div className="lt-field-row">
          <label className="lt-field">
            <span>Regular payment</span>
            <input type="number" min="0" step="0.01" value={form.payment_amount} onChange={(e) => setField('payment_amount', e.target.value)} />
          </label>
          <label className="lt-field">
            <span>Due day of month</span>
            <input type="number" min="1" max="31" value={form.due_day} onChange={(e) => setField('due_day', e.target.value)} />
          </label>
        </div>
        <div className="lt-field-row">
          <label className="lt-field">
            <span>Interest rate %</span>
            <input type="number" min="0" step="0.001" value={form.interest_rate} onChange={(e) => setField('interest_rate', e.target.value)} />
          </label>
          <label className="lt-field">
            <span>Start date</span>
            <input type="date" value={form.start_date} onChange={(e) => setField('start_date', e.target.value)} />
          </label>
        </div>
        {loan ? (
          <label className="lt-field">
            <span>Status</span>
            <select value={form.status} onChange={(e) => setField('status', e.target.value)}>
              <option value="active">Active</option>
              <option value="paid_off">Paid off</option>
            </select>
          </label>
        ) : null}
        <label className="lt-field">
          <span>Notes</span>
          <textarea rows="3" value={form.notes} onChange={(e) => setField('notes', e.target.value)} />
        </label>
        <div className="lt-modal-actions">
          <button type="button" className="lt-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="lt-btn lt-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save loan'}</button>
        </div>
      </form>
    </DraggableModal>
  );
}
