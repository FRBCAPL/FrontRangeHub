import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './GuestApp.css';

import DraggableModal from '@shared/components/modal/modal/DraggableModal';

const GuestLeagueApp = () => {
  const navigate = useNavigate();
     const [currentView, setCurrentView] = useState('info');
  const [guestUser] = useState({
    firstName: 'Guest',
    lastName: 'User',
    email: 'guest@frontrangepool.com',
    pin: 'GUEST'
  });
  const [loading] = useState(false);
  const [error] = useState(null);
  const [showJoinModal, setShowJoinModal] = useState(false);
     const [joinFormData, setJoinFormData] = useState({
     firstName: '',
     lastName: '',
     email: '',
     phone: '',
     experience: 'beginner',
     fargoRate: '',
     currentLeague: '',
     currentRanking: '',
     message: ''
   });
  const [submittingJoin, setSubmittingJoin] = useState(false);

  const handleBackToHub = () => {
    navigate('/');
  };

  const handleJoinLeague = () => {
    console.log('Opening join modal...');
    setShowJoinModal(true);
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    
    // Validate required fields
    if (!joinFormData.firstName || !joinFormData.lastName || !joinFormData.email) {
      alert('Please fill in all required fields (First Name, Last Name, and Email)');
      return;
    }

    setSubmittingJoin(true);

    try {
      // For now, we'll simulate a submission and show a success message
      // In a real implementation, this would send to the backend
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate API call
      
                           alert(`🏆 Thank you for your interest in joining the Front Range Pool League BCAPL Singles Division!\n\nWe've received your application:\n\nName: ${joinFormData.firstName} ${joinFormData.lastName}\nEmail: ${joinFormData.email}\nExperience: ${joinFormData.experience}${joinFormData.fargoRate ? `\nFargoRate: ${joinFormData.fargoRate}` : ''}${joinFormData.currentLeague ? `\nCurrent League: ${joinFormData.currentLeague}` : ''}${joinFormData.currentRanking ? `\nCurrent Ranking: ${joinFormData.currentRanking}` : ''}\n\nWe'll contact you at ${joinFormData.email} within 24-48 hours to set up your player profile and get you started in the BCAPL singles division!\n\nIn the meantime, you can also reach us directly at: frbcapl@gmail.com`);
      
             // Reset form and close modal
       setJoinFormData({
         firstName: '',
         lastName: '',
         email: '',
         phone: '',
         experience: 'beginner',
         fargoRate: '',
         currentLeague: '',
         currentRanking: '',
         message: ''
       });
      setShowJoinModal(false);
    } catch (error) {
      alert('There was an error submitting your application. Please try again or contact us directly at frbcapl@gmail.com');
    } finally {
      setSubmittingJoin(false);
    }
  };

  if (loading) {
    return (
      <div className="guest-app-container">
        <div className="guest-app-header">
          <h1>🏆 League App - Guest Preview</h1>
          <p>Loading guest access...</p>
          <div className="guest-badge">👀 Guest Mode - Limited Access</div>
        </div>
        <div className="loading-spinner">Authenticating guest user...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="guest-app-container">
        <div className="guest-app-header">
          <h1>🏆 League App - Guest Preview</h1>
          <p>Error loading guest access</p>
          <div className="guest-badge">👀 Guest Mode - Limited Access</div>
        </div>
        <div className="error-message">
          <p>Error: {error}</p>
          <button onClick={handleBackToHub} className="back-btn">
            ← Back to Hub
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="guest-app-container">
      {/* Header */}
      <div className="guest-app-header">
        <h1>🏆 League App - Guest Preview</h1>
        <p>This preview shows league information. It does not load players or standings from the old database.</p>
        <div className="guest-badge">👀 Guest Mode - Limited Access</div>
        
        <div className="guest-actions">
          <button onClick={handleBackToHub} className="back-btn">
            ← Back to Hub
          </button>
          <button onClick={handleJoinLeague} className="join-btn">
            Join League
          </button>
        </div>
      </div>

             {/* View Tabs */}
       <div className="view-tabs">
         <button 
           className={`tab-btn ${currentView === 'info' ? 'active' : ''}`}
           onClick={() => setCurrentView('info')}
         >
           ℹ️ League Info
         </button>
       </div>

      {/* Content */}
      <div className="content-area">
        {currentView === 'info' && (
          <div className="info-section">
            <h2>League Information</h2>
            
                         <div className="info-cards">
               <div className="info-card">
                 <h3>🏆 League Structure</h3>
                 <p>BCAPL Singles Division - Hybrid Format</p>
                 <ul>
                   <li>Maximum 30 players per session</li>
                   <li>10-week sessions with two phases</li>
                   <li>Phase 1 - Weeks 1-6: <br></br>Scheduled opponents (6 matches)</li>
                   <li>Phase 2 - Weeks 7-10: <br></br>Challenge matches (2-4 matches)</li>
                   <li>FargoRate integrated rankings</li>
                 </ul>
               </div>

               <div className="info-card">
                 <h3>📅 Match System</h3>
                 <p>Flexible scheduling with two distinct phases</p>
                 <ul>
                   <li>Phase 1: 6 assigned opponents (any time, any location)</li>
                   <li>Phase 2: Challenge matches (up to 4 spots higher)</li>
                   <li>Race to 5 games per match</li>
                   <li>10 points per game won + 10 bonus for match winner</li>
                 </ul>
               </div>

               <div className="info-card">
                 <h3>💬 Communication</h3>
                 <p>Official scheduling hub and coordination system</p>
                 <ul>
                   <li>League website: https://frusapl.com</li>
                   <li>Scheduling Hub for match coordination</li>
                   <li>Direct messaging between players</li>
                   <li>League chat room for announcements</li>
                 </ul>
               </div>

               <div className="info-card">
                 <h3>📊 Statistics & Rankings</h3>
                 <p>FargoRate integrated scoring and tracking</p>
                 <ul>
                   <li>BCAPL scoring app for all matches</li>
                   <li>FargoRate standings and statistics</li>
                   <li>Total points determine final rankings</li>
                   <li>Handicapping based on FargoRate difference</li>
                 </ul>
               </div>

                            <div className="info-card">
                <h3>💰 Fee Structure</h3>
                <p>Transparent pricing for BCAPL singles division</p>
                <ul>
                  <li>Registration: $30 per player per division</li>
                  <li>Weekly dues: $10 per week</li>
                  <li>Sessions: 10 weeks long</li>
                  <li>Maximum: 30 players per division</li>
                </ul>
              </div>

              <div className="info-card">
                <h3>🏆 Prize Payouts</h3>
                <p>Estimated payouts for BCAPL singles division based on 30 players</p>
                <h4 style={{ marginTop: '0.5rem', color: '#4CAF50', fontSize: '1rem' }}>🏅 Main Payouts</h4>
                <ul>
                  <li>1st Place: $600</li>
                  <li>2nd Place: $500</li>
                  <li>3rd Place: $400</li>
                  <li>4th Place: $300</li>
                </ul>
                     <h4 style={{ marginTop: '0.5rem', color: '#4CAF50', fontSize: '1rem' }}>🎁 Special Awards ($100 each)</h4>
                 <ul>
                   <li>Most Challenge Positions Gained (most spots climbed during challenge phase)</li>
                   <li>Biggest FargoRate Increase (min. 200+ robustness at end)</li>
                   <li>Sportsmanship Award (by player vote)</li>
                   <li>Random Drawing for Full Participation (all 10 matches completed)</li>
                   <li>Random Drawing for Full Pre-payment (paid in full before week 2)</li>
                 </ul>
                <p style={{ 
                  marginTop: '1rem', 
                  fontSize: '0.85rem', 
                  color: '#ccc', 
                  fontStyle: 'italic',
                  borderTop: '1px solid rgba(255, 255, 255, 0.2)',
                  paddingTop: '0.5rem'
                }}>
                  <strong>Note:</strong> Places paid, amounts, and special prizes subject to change based on number of players in division.
                </p>
              </div>
            </div>

            <div className="join-section">
              <h3>Ready to Join?</h3>
              <p>Become a member to access all features and start competing!</p>
              <button onClick={handleJoinLeague} className="join-btn-large">
                🏆 Join the League Today
              </button>
              <p className="contact-info">
                Contact: <strong>frbcapl@gmail.com</strong>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Join League Modal */}
      {showJoinModal && (
        <DraggableModal
          open={showJoinModal}
          onClose={() => setShowJoinModal(false)}
          title="🏆 Join Front Range Pool League - BCAPL Singles Division"
          maxWidth="700px"
        >
                     <form onSubmit={handleJoinSubmit}>
             <div style={{ 
               display: 'grid', 
               gridTemplateColumns: '1fr 1fr', 
               gap: '1rem',
               marginBottom: '0.75rem'
             }}>
               <div>
                 <label htmlFor="firstName" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>First Name *</label>
                 <input
                   type="text"
                   id="firstName"
                   value={joinFormData.firstName}
                   onChange={(e) => setJoinFormData({...joinFormData, firstName: e.target.value})}
                   required
                   placeholder="Enter your first name"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>

               <div>
                 <label htmlFor="lastName" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Last Name *</label>
                 <input
                   type="text"
                   id="lastName"
                   value={joinFormData.lastName}
                   onChange={(e) => setJoinFormData({...joinFormData, lastName: e.target.value})}
                   required
                   placeholder="Enter your last name"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>
             </div>

             <div style={{ 
               display: 'grid', 
               gridTemplateColumns: '1fr 1fr', 
               gap: '1rem',
               marginBottom: '0.75rem'
             }}>
               <div>
                 <label htmlFor="email" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Email Address *</label>
                 <input
                   type="email"
                   id="email"
                   value={joinFormData.email}
                   onChange={(e) => setJoinFormData({...joinFormData, email: e.target.value})}
                   required
                   placeholder="Enter your email address"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>

               <div>
                 <label htmlFor="phone" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Phone Number</label>
                 <input
                   type="tel"
                   id="phone"
                   value={joinFormData.phone}
                   onChange={(e) => setJoinFormData({...joinFormData, phone: e.target.value})}
                   placeholder="Enter your phone number (optional)"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>
             </div>

             <div style={{ 
               display: 'grid', 
               gridTemplateColumns: '1fr 1fr', 
               gap: '1rem',
               marginBottom: '0.75rem'
             }}>
               <div>
                 <label htmlFor="fargoRate" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Fargo Rate, if applicable</label>
                 <input
                   type="number"
                   id="fargoRate"
                   value={joinFormData.fargoRate}
                   onChange={(e) => setJoinFormData({...joinFormData, fargoRate: e.target.value})}
                   min="0"
                   max="850"
                   placeholder="Enter your Fargo rate (optional)"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>

               <div>
                 <label htmlFor="experience" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Experience Level</label>
                 <select
                   id="experience"
                   value={joinFormData.experience}
                   onChange={(e) => setJoinFormData({...joinFormData, experience: e.target.value})}
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 >
                   <option value="beginner">Beginner</option>
                   <option value="intermediate">Intermediate</option>
                   <option value="advanced">Advanced</option>
                   <option value="expert">Expert</option>
                 </select>
               </div>
             </div>

             <div style={{ 
               display: 'grid', 
               gridTemplateColumns: '1fr 1fr', 
               gap: '1rem',
               marginBottom: '0.75rem'
             }}>
               <div>
                 <label htmlFor="currentLeague" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Current League (Optional)</label>
                 <input
                   type="text"
                   id="currentLeague"
                   value={joinFormData.currentLeague}
                   onChange={(e) => setJoinFormData({...joinFormData, currentLeague: e.target.value})}
                   placeholder="e.g., APA, BCA, Local League"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>

               <div>
                 <label htmlFor="currentRanking" style={{
                   display: 'block',
                   color: '#fff',
                   marginBottom: '0.5rem',
                   fontWeight: 'bold',
                   fontSize: '1rem'
                 }}>Current Ranking (Optional)</label>
                 <input
                   type="text"
                   id="currentRanking"
                   value={joinFormData.currentRanking}
                   onChange={(e) => setJoinFormData({...joinFormData, currentRanking: e.target.value})}
                   placeholder="e.g., 5, 6, 7, 8, 9"
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     boxSizing: 'border-box'
                   }}
                 />
               </div>
             </div>

             <div style={{ marginBottom: '0.75rem' }}>
               <label htmlFor="message" style={{
                 display: 'block',
                 color: '#fff',
                 marginBottom: '0.5rem',
                 fontWeight: 'bold',
                 fontSize: '1rem'
               }}>Additional Message (Optional)</label>
                                <textarea
                   id="message"
                   value={joinFormData.message}
                   onChange={(e) => setJoinFormData({...joinFormData, message: e.target.value})}
                   placeholder="Tell us about your pool experience, goals, or any questions you have..."
                   style={{
                     width: '100%',
                     padding: '0.8rem',
                     border: '2px solid rgba(255, 255, 255, 0.2)',
                     borderRadius: '8px',
                     background: 'rgba(255, 255, 255, 0.1)',
                     color: '#fff',
                     fontSize: '1rem',
                     minHeight: '60px',
                     maxHeight: '80px',
                     resize: 'vertical',
                     boxSizing: 'border-box'
                   }}
                 />
             </div>

                           <div style={{
                 display: 'flex',
                 gap: '1rem',
                 marginTop: '0.5rem'
               }}>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                disabled={submittingJoin}
                style={{
                  flex: 1,
                  padding: '0.8rem 1.2rem',
                  background: 'transparent',
                  color: '#ccc',
                  border: '2px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: '8px',
                  fontSize: '1rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingJoin}
                style={{
                  flex: 1,
                  padding: '0.8rem 1.2rem',
                  background: 'linear-gradient(45deg, #4CAF50, #45a049)',
                  color: 'white',
                  border: '2px solid #4CAF50',
                  borderRadius: '8px',
                  fontSize: '1rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease'
                }}
              >
                                 {submittingJoin ? 'Submitting...' : '🏆 Join BCAPL Singles Division'}
              </button>
            </div>
          </form>

                     <div style={{
             background: 'rgba(76, 175, 80, 0.1)',
             border: '1px solid rgba(76, 175, 80, 0.3)',
             borderRadius: '8px',
             padding: '0.6rem',
             marginTop: '0.5rem'
           }}>
                         <h3 style={{
               color: '#4CAF50',
               margin: '0 0 0.5rem 0',
               fontSize: '1rem',
               fontWeight: 'bold'
             }}>📋 What to Expect</h3>
                           <ul style={{
                margin: '0',
                paddingLeft: '1rem',
                color: '#ccc',
                fontSize: '0.9rem',
                lineHeight: '1.3'
              }}>
                <li>We'll review your application and contact you as soon as possible</li>
                                 <li>After registration fee is received, you'll be placed in an appropriate BCAPL singles division based on division availability</li>
                <li>Start competing in regular season matches and BCAPL tournaments</li>
                <li>Track your standings and statistics throughout the BCAPL season</li>
              </ul>
          </div>
        </DraggableModal>
      )}
    </div>
  );
};

export default GuestLeagueApp;
