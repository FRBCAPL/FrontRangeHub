import React from 'react';
import { formatDate, formatMoney, loanProgress, nextDueDate, paidOnLoan } from '../../utils/loanMath.js';

export default function LoanCard({ loan, payments, onOpen }) {
  const progress = loanProgress(loan);
  const due = loan.status === 'paid_off' ? null : nextDueDate(loan.due_day);
  const paid = paidOnLoan(payments, loan.id);

  return (
    <button type="button" className={`lt-card${loan.status === 'paid_off' ? ' is-paid' : ''}`} onClick={() => onOpen(loan.id)}>
      <div className="lt-card-top">
        <div>
          <h2>{loan.name}</h2>
          <p>{loan.lender || 'No lender listed'}</p>
        </div>
        <span className={`lt-pill${loan.status === 'paid_off' ? ' is-paid' : ''}`}>
          {loan.status === 'paid_off' ? 'Paid off' : 'Active'}
        </span>
      </div>
      <div className="lt-card-balance">
        <strong>{formatMoney(loan.current_balance)}</strong>
        <span>left of {formatMoney(loan.original_amount)}</span>
      </div>
      <div className="lt-bar" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="lt-card-meta">
        <span>{progress}% paid down</span>
        <span>{formatMoney(paid)} recorded</span>
        {loan.payment_amount ? <span>{formatMoney(loan.payment_amount)} / payment</span> : null}
        {due ? <span>Next due {formatDate(due)}</span> : null}
      </div>
    </button>
  );
}
