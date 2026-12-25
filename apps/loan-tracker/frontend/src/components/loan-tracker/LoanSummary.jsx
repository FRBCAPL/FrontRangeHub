import React from 'react';
import { formatMoney } from '../../utils/loanMath.js';

export default function LoanSummary({ summary }) {
  return (
    <div className="lt-stats">
      <div className="lt-stat">
        <small>Still owed</small>
        <strong>{formatMoney(summary.remaining)}</strong>
        <span>{summary.activeCount} active loan{summary.activeCount === 1 ? '' : 's'}</span>
      </div>
      <div className="lt-stat">
        <small>Paid so far</small>
        <strong>{formatMoney(summary.paid)}</strong>
        <span>All recorded payments</span>
      </div>
      <div className="lt-stat">
        <small>Monthly payments</small>
        <strong>{formatMoney(summary.monthly)}</strong>
        <span>From active loans</span>
      </div>
      <div className="lt-stat">
        <small>Paid off</small>
        <strong>{summary.paidOffCount}</strong>
        <span>Loans at zero</span>
      </div>
    </div>
  );
}
