import React from 'react';
import {
  formatDate,
  formatMoney,
  loanProgress,
  methodLabel,
  nextDueDate,
  paidOnLoan,
  paymentsForLoan,
} from '../../utils/loanMath.js';

export default function LoanDetail({
  loan,
  payments,
  onBack,
  onEdit,
  onDelete,
  onAddPayment,
  onEditPayment,
  onDeletePayment,
}) {
  const history = paymentsForLoan(payments, loan.id);
  const due = loan.status === 'paid_off' ? null : nextDueDate(loan.due_day);

  return (
    <section className="lt-detail">
      <button type="button" className="lt-back" onClick={onBack}>← All loans</button>
      <header className="lt-detail-head">
        <div>
          <h1>{loan.name}</h1>
          <p>{loan.lender || 'No lender listed'}{loan.interest_rate != null && loan.interest_rate !== '' ? ` · ${loan.interest_rate}%` : ''}</p>
        </div>
        <div className="lt-detail-actions">
          <button type="button" className="lt-btn lt-btn-primary" onClick={onAddPayment}>Record payment</button>
          <button type="button" className="lt-btn" onClick={onEdit}>Edit loan</button>
          <button type="button" className="lt-btn lt-btn-danger" onClick={onDelete}>Delete</button>
        </div>
      </header>

      <div className="lt-stats">
        <div className="lt-stat">
          <small>Still owed</small>
          <strong>{formatMoney(loan.current_balance)}</strong>
          <span>{loanProgress(loan)}% paid down</span>
        </div>
        <div className="lt-stat">
          <small>Original</small>
          <strong>{formatMoney(loan.original_amount)}</strong>
          <span>{loan.start_date ? `Started ${formatDate(loan.start_date)}` : 'No start date'}</span>
        </div>
        <div className="lt-stat">
          <small>Recorded payments</small>
          <strong>{formatMoney(paidOnLoan(payments, loan.id))}</strong>
          <span>{history.length} payment{history.length === 1 ? '' : 's'}</span>
        </div>
        <div className="lt-stat">
          <small>Next due</small>
          <strong>{due ? formatDate(due) : '—'}</strong>
          <span>{loan.payment_amount ? `${formatMoney(loan.payment_amount)} regular payment` : 'No regular payment set'}</span>
        </div>
      </div>

      {loan.notes ? <p className="lt-notes">{loan.notes}</p> : null}

      <h2 className="lt-section-title">Payment history</h2>
      {history.length === 0 ? (
        <p className="lt-empty">No payments recorded yet. Add the first one when you pay.</p>
      ) : (
        <ul className="lt-pay-list">
          {history.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{formatMoney(p.amount)}</strong>
                <span>{formatDate(p.paid_on)} · {methodLabel(p.method)}</span>
                {p.principal_amount != null || p.interest_amount != null ? (
                  <span>
                    {p.principal_amount != null ? `${formatMoney(p.principal_amount)} principal` : ''}
                    {p.principal_amount != null && p.interest_amount != null ? ' · ' : ''}
                    {p.interest_amount != null ? `${formatMoney(p.interest_amount)} interest` : ''}
                  </span>
                ) : null}
                {p.notes ? <span>{p.notes}</span> : null}
              </div>
              <div className="lt-pay-actions">
                <button type="button" className="lt-btn" onClick={() => onEditPayment(p)}>Edit</button>
                <button type="button" className="lt-btn lt-btn-danger" onClick={() => onDeletePayment(p)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
