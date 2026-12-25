import { money, todayIso } from '../utils/loanMath.js';

const STORAGE_KEY = 'frph-loan-tracker-v1';

function emptyState() {
  return { loans: [], payments: [] };
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    return {
      loans: Array.isArray(parsed.loans) ? parsed.loans : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    };
  } catch {
    return emptyState();
  }
}

function writeState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    loans: state.loans || [],
    payments: state.payments || [],
  }));
}

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function nowIso() {
  return new Date().toISOString();
}

export function localList() {
  return readState();
}

export function localHasData() {
  const state = readState();
  return state.loans.length > 0 || state.payments.length > 0;
}

export function localClear() {
  localStorage.removeItem(STORAGE_KEY);
}

export function localSaveLoan(input) {
  const state = readState();
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Loan name is required.');

  const original = money(input.original_amount);
  const balance = input.current_balance === '' || input.current_balance == null
    ? original
    : money(input.current_balance);

  const row = {
    id: input.id || newId(),
    name,
    lender: String(input.lender || '').trim(),
    original_amount: original,
    current_balance: Math.max(0, balance),
    interest_rate: input.interest_rate === '' || input.interest_rate == null ? null : Number(input.interest_rate),
    payment_amount: input.payment_amount === '' || input.payment_amount == null ? null : money(input.payment_amount),
    due_day: input.due_day === '' || input.due_day == null ? null : Number(input.due_day),
    start_date: input.start_date || null,
    notes: String(input.notes || ''),
    status: input.status === 'paid_off' || balance <= 0 ? 'paid_off' : 'active',
    created_at: input.created_at || nowIso(),
    updated_at: nowIso(),
  };

  const idx = state.loans.findIndex((l) => l.id === row.id);
  if (idx >= 0) state.loans[idx] = { ...state.loans[idx], ...row, created_at: state.loans[idx].created_at };
  else state.loans.push(row);
  writeState(state);
  return row;
}

export function localDeleteLoan(id) {
  const state = readState();
  state.loans = state.loans.filter((l) => l.id !== id);
  state.payments = state.payments.filter((p) => p.loan_id !== id);
  writeState(state);
}

export function localSavePayment(input) {
  const state = readState();
  const loan = state.loans.find((l) => l.id === input.loan_id);
  if (!loan) throw new Error('Loan not found.');

  const amount = money(input.amount);
  if (amount <= 0) throw new Error('Payment amount must be more than zero.');

  const principal = input.principal_amount === '' || input.principal_amount == null
    ? amount
    : money(input.principal_amount);
  const apply = input.apply_to_balance !== false;
  const existing = input.id ? state.payments.find((p) => p.id === input.id) : null;

  const row = {
    id: existing?.id || newId(),
    loan_id: loan.id,
    paid_on: input.paid_on || todayIso(),
    amount,
    principal_amount: principal,
    interest_amount: input.interest_amount === '' || input.interest_amount == null ? null : money(input.interest_amount),
    method: input.method || 'other',
    notes: String(input.notes || ''),
    created_at: existing?.created_at || nowIso(),
    updated_at: nowIso(),
  };

  if (existing) {
    state.payments = state.payments.map((p) => (p.id === row.id ? row : p));
  } else {
    state.payments.push(row);
    if (apply) {
      loan.current_balance = Math.max(0, money(loan.current_balance) - principal);
      if (loan.current_balance === 0) loan.status = 'paid_off';
      loan.updated_at = nowIso();
    }
  }

  writeState(state);
  return { payment: row, loan };
}

export function localDeletePayment(id, restoreBalance = true) {
  const state = readState();
  const payment = state.payments.find((p) => p.id === id);
  if (!payment) throw new Error('Payment not found.');
  state.payments = state.payments.filter((p) => p.id !== id);
  const loan = state.loans.find((l) => l.id === payment.loan_id);
  if (loan && restoreBalance) {
    loan.current_balance = money(loan.current_balance) + money(payment.principal_amount ?? payment.amount);
    loan.status = 'active';
    loan.updated_at = nowIso();
  }
  writeState(state);
  return loan || null;
}
