export const PAYMENT_METHODS = [
  { id: 'transfer', label: 'Bank transfer' },
  { id: 'check', label: 'Check' },
  { id: 'card', label: 'Card' },
  { id: 'cash', label: 'Cash' },
  { id: 'other', label: 'Other' },
];

export function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function formatMoney(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(money(value));
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function methodLabel(id) {
  return PAYMENT_METHODS.find((m) => m.id === id)?.label || 'Other';
}

export function nextDueDate(dueDay, from = new Date()) {
  const day = Number(dueDay);
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const lastThis = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  let candidate = new Date(start.getFullYear(), start.getMonth(), Math.min(day, lastThis));
  if (candidate < start) {
    const lastNext = new Date(start.getFullYear(), start.getMonth() + 2, 0).getDate();
    candidate = new Date(start.getFullYear(), start.getMonth() + 1, Math.min(day, lastNext));
  }
  const m = String(candidate.getMonth() + 1).padStart(2, '0');
  const d = String(candidate.getDate()).padStart(2, '0');
  return `${candidate.getFullYear()}-${m}-${d}`;
}

export function loanProgress(loan) {
  const original = money(loan?.original_amount);
  const balance = money(loan?.current_balance);
  if (original <= 0) return balance <= 0 ? 100 : 0;
  const paidDown = Math.max(0, original - balance);
  return Math.max(0, Math.min(100, Math.round((paidDown / original) * 100)));
}

export function summarizeLoans(loans, payments) {
  const active = (loans || []).filter((l) => l.status !== 'paid_off');
  const remaining = active.reduce((sum, l) => sum + money(l.current_balance), 0);
  const monthly = active.reduce((sum, l) => sum + money(l.payment_amount), 0);
  const paid = (payments || []).reduce((sum, p) => sum + money(p.amount), 0);
  return {
    activeCount: active.length,
    paidOffCount: (loans || []).length - active.length,
    remaining: money(remaining),
    monthly: money(monthly),
    paid: money(paid),
  };
}

export function paymentsForLoan(payments, loanId) {
  return (payments || [])
    .filter((p) => p.loan_id === loanId)
    .sort((a, b) => String(b.paid_on).localeCompare(String(a.paid_on)));
}

export function paidOnLoan(payments, loanId) {
  return money(paymentsForLoan(payments, loanId).reduce((sum, p) => sum + money(p.amount), 0));
}
