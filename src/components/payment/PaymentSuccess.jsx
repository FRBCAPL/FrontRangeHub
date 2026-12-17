import React from 'react';
import { useNavigate } from 'react-router-dom';
import './PaymentSuccess.css';

const PaymentSuccess = () => {
  const navigate = useNavigate();

  return (
    <div className="payment-success-container">
      <div className="unknown-section">
        <div className="unknown-icon">ℹ️</div>
        <h2>This return does not change the ladder</h2>
        <p>
          This page is left over from the old payment return. It does not grant a ladder position,
          and it does not change the live ladder.
        </p>
        <p>Use Claim your position on the sign-in screen.</p>
        <div className="action-buttons">
          <button onClick={() => navigate('/ladder')} className="return-btn">
            Go to the ladder sign-in
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentSuccess;
