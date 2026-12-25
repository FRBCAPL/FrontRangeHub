import React, { useCallback, useEffect, useMemo, useState } from 'react';
import LoanCard from './LoanCard.jsx';
import LoanConfirmModal from './LoanConfirmModal.jsx';
import LoanDetail from './LoanDetail.jsx';
import LoanFormModal from './LoanFormModal.jsx';
import LoanSummary from './LoanSummary.jsx';
import PaymentFormModal from './PaymentFormModal.jsx';
import {
  LOAN_TRACKER_SQL,
  deleteLoan,
  deletePayment,
  loadLoanTracker,
  saveLoan,
  savePayment,
  uploadLocalLoansToCloud,
} from '../../services/loanTrackerService.js';
import { summarizeLoans } from '../../utils/loanMath.js';
import './loan-tracker.css';

export default function LoanTrackerApp() {
  const [mode, setMode] = useState('local');
  const [loans, setLoans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [localPending, setLocalPending] = useState(false);
  const [filter, setFilter] = useState('active');
  const [openLoanId, setOpenLoanId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loanForm, setLoanForm] = useState({ open: false, loan: null });
  const [payForm, setPayForm] = useState({ open: false, payment: null });
  const [confirm, setConfirm] = useState(null);

  const refresh = useCallback(async () => {
    setError('');
    const data = await loadLoanTracker();
    setMode(data.mode);
    setLoans(data.loans);
    setPayments(data.payments);
    setLocalPending(Boolean(data.localPending));
    return data;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refresh();
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load loans.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [refresh]);

  const openLoan = loans.find((l) => l.id === openLoanId) || null;
  const summary = useMemo(() => summarizeLoans(loans, payments), [loans, payments]);
  const visibleLoans = loans.filter((loan) => {
    if (filter === 'all') return true;
    if (filter === 'paid_off') return loan.status === 'paid_off';
    return loan.status !== 'paid_off';
  });

  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
      await refresh();
    } catch (err) {
      setError(err.message || 'Something went wrong.');
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLoan = async (loan) => {
    await run(async () => {
      const saved = await saveLoan(loan, mode);
      if (!loan.id) setOpenLoanId(saved.id);
    });
    setLoanForm({ open: false, loan: null });
  };

  const handleSavePayment = async (payment) => {
    await run(async () => {
      await savePayment(payment, mode);
    });
    setPayForm({ open: false, payment: null });
  };

  const handleUpload = async () => {
    await run(async () => {
      await uploadLocalLoansToCloud();
    });
  };

  return (
    <div className="lt-page">
      {openLoan ? (
        <LoanDetail
          loan={openLoan}
          payments={payments}
          onBack={() => setOpenLoanId(null)}
          onEdit={() => setLoanForm({ open: true, loan: openLoan })}
          onDelete={() => setConfirm({
            title: 'Delete this loan?',
            message: `This removes ${openLoan.name} and every payment recorded on it.`,
            confirmLabel: 'Delete loan',
            action: async () => {
              await run(async () => { await deleteLoan(openLoan.id, mode); });
              setOpenLoanId(null);
              setConfirm(null);
            },
          })}
          onAddPayment={() => setPayForm({ open: true, payment: null })}
          onEditPayment={(payment) => setPayForm({ open: true, payment })}
          onDeletePayment={(payment) => setConfirm({
            title: 'Delete this payment?',
            message: 'The payment will be removed and its principal will be added back to what you still owe.',
            confirmLabel: 'Delete payment',
            action: async () => {
              await run(async () => { await deletePayment(payment.id, mode, true); });
              setConfirm(null);
            },
          })}
        />
      ) : (
        <>
          <header className="lt-head">
            <div>
              <h1>Loan Tracker</h1>
              <p>Personal loans and the payments you have made. Only you can open this from Admin.</p>
            </div>
            <button type="button" className="lt-btn lt-btn-primary" onClick={() => setLoanForm({ open: true, loan: null })}>
              Add a loan
            </button>
          </header>

          {mode === 'local' ? (
            <p className="lt-banner">
              Saving on this device for now. To keep the same loans on your phone and computer, run
              {' '}<code>{LOAN_TRACKER_SQL}</code> in the Supabase SQL editor, then refresh.
            </p>
          ) : null}

          {mode === 'cloud' && localPending ? (
            <div className="lt-banner lt-banner-row">
              <span>This browser still has loans saved locally. Upload them so they are not left behind.</span>
              <button type="button" className="lt-btn lt-btn-primary" onClick={handleUpload} disabled={busy}>
                Upload local loans
              </button>
            </div>
          ) : null}

          {error ? <p className="lt-error">{error}</p> : null}
          {loading ? <p className="lt-empty">Loading loans…</p> : <LoanSummary summary={summary} />}

          <div className="lt-filters" role="tablist" aria-label="Loan filter">
            {[
              { id: 'active', label: 'Active' },
              { id: 'paid_off', label: 'Paid off' },
              { id: 'all', label: 'All' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`lt-filter${filter === tab.id ? ' is-on' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {!loading && visibleLoans.length === 0 ? (
            <p className="lt-empty">
              {loans.length === 0
                ? 'No loans yet. Add the first one to start tracking payments.'
                : 'No loans in this list.'}
            </p>
          ) : (
            <div className="lt-grid">
              {visibleLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} payments={payments} onOpen={setOpenLoanId} />
              ))}
            </div>
          )}
        </>
      )}

      {openLoan && error ? <p className="lt-error">{error}</p> : null}

      <LoanFormModal
        key={loanForm.open ? (loanForm.loan?.id || 'new-loan') : 'loan-closed'}
        open={loanForm.open}
        loan={loanForm.loan}
        busy={busy}
        onClose={() => setLoanForm({ open: false, loan: null })}
        onSave={handleSaveLoan}
      />
      <PaymentFormModal
        key={payForm.open ? (payForm.payment?.id || 'new-payment') : 'payment-closed'}
        open={payForm.open}
        loan={openLoan}
        payment={payForm.payment}
        busy={busy}
        onClose={() => setPayForm({ open: false, payment: null })}
        onSave={handleSavePayment}
      />
      <LoanConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.action?.()}
      />
    </div>
  );
}
