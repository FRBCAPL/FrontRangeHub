import React, { useState, useEffect } from 'react';
import { supabaseDataService } from '@shared/services/services/supabaseDataService.js';
import './PendingClaimsManager.css';

function mapPendingUser(user) {
  const ladder = Array.isArray(user.ladder_profiles) ? user.ladder_profiles[0] : null;
  return {
    id: user.id,
    firstName: user.first_name || '',
    lastName: user.last_name || '',
    email: user.email || '',
    phone: user.phone || '',
    submittedAt: user.created_at,
    claimMessage: user.claim_message || '',
    ladderInfo: ladder ? {
      position: ladder.position,
      fargoRate: ladder.fargo_rate,
      wins: ladder.wins || 0,
      losses: ladder.losses || 0
    } : null
  };
}

const PendingClaimsManager = ({ onClose }) => {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchPendingClaims();
  }, []);

  const fetchPendingClaims = async () => {
    try {
      const result = await supabaseDataService.getPendingUsers();
      if (result.success) {
        setClaims((result.users || []).map(mapPendingUser));
      } else {
        setError(result.error || 'Error fetching pending claims');
      }
    } catch (error) {
      console.error('Fetch claims error:', error);
      setError('Error fetching pending claims');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (claimId) => {
    if (!confirm('Approve this account? They can sign in after this. Ladder ranks are not changed.')) {
      return;
    }

    setProcessing(true);
    setError('');

    try {
      const result = await supabaseDataService.approveUser(claimId);
      if (result.success) {
        setClaims(prev => prev.filter(claim => claim.id !== claimId));
        alert('Account claim approved successfully!');
      } else {
        setError(result.error || 'Error approving claim');
      }
    } catch (error) {
      console.error('Approve error:', error);
      setError('Error approving claim');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (claimId) => {
    if (!confirm('Reject this account? They stay off the approved list. Ladder ranks are not changed.')) {
      return;
    }

    setProcessing(true);
    setError('');

    try {
      const result = await supabaseDataService.rejectUser(claimId);
      if (result.success) {
        setClaims(prev => prev.filter(claim => claim.id !== claimId));
        alert('Account claim rejected.');
      } else {
        setError(result.error || 'Error rejecting claim');
      }
    } catch (error) {
      console.error('Reject error:', error);
      setError('Error rejecting claim');
    } finally {
      setProcessing(false);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="pending-claims-overlay">
        <div className="pending-claims-modal">
          <div className="loading">Loading pending claims...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="pending-claims-overlay">
      <div className="pending-claims-modal">
        <div className="pending-claims-header">
          <h2>Pending Account Claims</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>

        <div className="pending-claims-content">
          {error && <div className="error-message">{error}</div>}

          {claims.length === 0 ? (
            <div className="no-claims">
              <p>No pending account claims</p>
            </div>
          ) : (
            <div className="claims-list">
              {claims.map((claim) => (
                <div key={claim.id} className="claim-item">
                  <div className="claim-header">
                    <h3>{claim.firstName} {claim.lastName}</h3>
                    <span className="claim-date">{formatDate(claim.submittedAt)}</span>
                  </div>

                  <div className="claim-details">
                    <div className="contact-info">
                      <p><strong>Email:</strong> {claim.email}</p>
                      {claim.phone && <p><strong>Phone:</strong> {claim.phone}</p>}
                    </div>

                    {claim.ladderInfo && (
                      <div className="ladder-info">
                        <p><strong>Ladder Position:</strong> #{claim.ladderInfo.position}</p>
                        <p><strong>Fargo Rate:</strong> {claim.ladderInfo.fargoRate}</p>
                        <p><strong>Record:</strong> {claim.ladderInfo.wins}W - {claim.ladderInfo.losses}L</p>
                      </div>
                    )}

                    {claim.claimMessage && (
                      <div className="claim-message">
                        <p><strong>Message:</strong></p>
                        <p>{claim.claimMessage}</p>
                      </div>
                    )}
                  </div>

                  <div className="claim-actions">
                    <button
                      className="approve-btn"
                      onClick={() => handleApprove(claim.id)}
                      disabled={processing}
                    >
                      Approve
                    </button>
                    <button
                      className="reject-btn"
                      onClick={() => handleReject(claim.id)}
                      disabled={processing}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default PendingClaimsManager;
