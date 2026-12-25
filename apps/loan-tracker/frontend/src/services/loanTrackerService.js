import { supabase } from '@shared/config/supabase.js';
import {
  localClear,
  localDeleteLoan,
  localDeletePayment,
  localHasData,
  localList,
  localSaveLoan,
  localSavePayment,
} from './loanTrackerLocalStore.js';

export const LOAN_TRACKER_SQL = 'supabase-migrations/loan-tracker-2026-12.sql';

function missingCloud(error) {
  const msg = String(error?.message || error || '');
  return /could not find the function|schema cache|does not exist/i.test(msg);
}

function unwrap(data, fallback) {
  if (!data || data.success === false) {
    throw new Error(data?.error || fallback);
  }
  return data;
}

async function cloudRpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (missingCloud(error)) {
      const miss = new Error('CLOUD_MISSING');
      miss.code = 'CLOUD_MISSING';
      throw miss;
    }
    throw new Error(error.message || 'Could not reach the loan tracker.');
  }
  return data;
}

export async function loadLoanTracker() {
  try {
    const data = unwrap(await cloudRpc('personal_loans_list'), 'Could not load loans.');
    return {
      mode: 'cloud',
      loans: data.loans || [],
      payments: data.payments || [],
      localPending: localHasData(),
    };
  } catch (err) {
    if (err.code !== 'CLOUD_MISSING') throw err;
    const local = localList();
    return {
      mode: 'local',
      loans: local.loans,
      payments: local.payments,
      localPending: false,
    };
  }
}

export async function saveLoan(loan, mode) {
  if (mode === 'cloud') {
    const data = unwrap(await cloudRpc('personal_loans_save_loan', { p_loan: loan }), 'Could not save the loan.');
    return data.loan;
  }
  return localSaveLoan(loan);
}

export async function deleteLoan(id, mode) {
  if (mode === 'cloud') {
    unwrap(await cloudRpc('personal_loans_delete_loan', { p_id: id }), 'Could not delete the loan.');
    return;
  }
  localDeleteLoan(id);
}

export async function savePayment(payment, mode) {
  if (mode === 'cloud') {
    const data = unwrap(await cloudRpc('personal_loans_save_payment', { p_payment: payment }), 'Could not save the payment.');
    return data;
  }
  return localSavePayment(payment);
}

export async function deletePayment(id, mode, restoreBalance = true) {
  if (mode === 'cloud') {
    unwrap(
      await cloudRpc('personal_loans_delete_payment', { p_id: id, p_restore_balance: restoreBalance }),
      'Could not delete the payment.'
    );
    return;
  }
  localDeletePayment(id, restoreBalance);
}

export async function uploadLocalLoansToCloud() {
  const local = localList();
  const idMap = {};

  for (const loan of local.loans) {
    const saved = unwrap(
      await cloudRpc('personal_loans_save_loan', {
        p_loan: {
          name: loan.name,
          lender: loan.lender,
          original_amount: loan.original_amount,
          current_balance: loan.current_balance,
          interest_rate: loan.interest_rate,
          payment_amount: loan.payment_amount,
          due_day: loan.due_day,
          start_date: loan.start_date,
          notes: loan.notes,
          status: loan.status,
        },
      }),
      'Could not upload a loan.'
    );
    idMap[loan.id] = saved.loan.id;
  }

  for (const payment of local.payments) {
    const loanId = idMap[payment.loan_id];
    if (!loanId) continue;
    unwrap(
      await cloudRpc('personal_loans_save_payment', {
        p_payment: {
          loan_id: loanId,
          paid_on: payment.paid_on,
          amount: payment.amount,
          principal_amount: payment.principal_amount,
          interest_amount: payment.interest_amount,
          method: payment.method,
          notes: payment.notes,
          apply_to_balance: false,
        },
      }),
      'Could not upload a payment.'
    );
  }

  localClear();
}
