import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { formatDateForDisplay } from '@shared/utils/utils/dateUtils';
import {
  getLadderTvTickerDurationSec,
  setLadderTvTickerDurationSec,
  LADDER_TV_TICKER_PRESET_SECS
} from '@shared/utils/utils/ladderTvTickerStorage.js';
import { csvToJson, getSampleCSV, validatePlayerData } from '@shared/utils/utils/csvToJson';
import { PUBLIC_APP_URL } from '@shared/config/config.js';
import { supabaseDataService } from '@shared/services/services/supabaseDataService.js';
import './LadderManagement.css';

const LadderManagement = ({ userEmail, userPin }) => {
  const navigate = useNavigate();
  const LEAGUE_ID = 'front-range-pool-hub';
  const [selectedLadder, setSelectedLadder] = useState('499-under');
  const [ladderData, setLadderData] = useState([]);
  const [importData, setImportData] = useState('');
  const [importMode, setImportMode] = useState('json'); // 'json' or 'csv'
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  
  // Match result states
  const [showMatchForm, setShowMatchForm] = useState(false);
  const [matchFormData, setMatchFormData] = useState({
    player1Id: '',
    player1Name: '',
    player1Position: '',
    player2Id: '',
    player2Name: '',
    player2Position: '',
    winnerId: '',
    score: '',
    matchDate: new Date().toISOString().split('T')[0],
    matchFormat: 'best-of-5',
    location: '',
    notes: ''
  });
  const [matchHistory, setMatchHistory] = useState([]);
  const [showMatchHistory, setShowMatchHistory] = useState(false);
  
  // Match editing states
  const [editingMatch, setEditingMatch] = useState(null);
  const [showEditMatchForm, setShowEditMatchForm] = useState(false);
  const [editMatchFormData, setEditMatchFormData] = useState({});
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [matchToDelete, setMatchToDelete] = useState(null);
  const [showTvLinksModal, setShowTvLinksModal] = useState(false);
  const [tvLinkCopiedKey, setTvLinkCopiedKey] = useState(null);
  const [tvTickerDraftSec, setTvTickerDraftSec] = useState(28);

  const ladders = [
    { name: '499-under', displayName: '499 & Under' },
    { name: '500-549', displayName: '500-549' },
    { name: '550-plus', displayName: '550+' }
  ];

  useEffect(() => {
    loadLadderData();
  }, [selectedLadder]);

  useEffect(() => {
    if (showTvLinksModal) setTvTickerDraftSec(getLadderTvTickerDurationSec());
  }, [showTvLinksModal]);

  const loadLadderData = async () => {
    try {
      setLoading(true);
      const result = await supabaseDataService.getLadderPlayersByNameIncludingInactive(selectedLadder);
      if (result.success && Array.isArray(result.data)) {
        const transformed = result.data
          .map((player) => ({
            _id: player.user_id,
            firstName: player.users?.first_name || 'Unknown',
            lastName: player.users?.last_name || 'Unknown',
            email: player.users?.email || '',
            position: player.position,
            fargoRate: player.fargo_rate ?? 0,
            isActive: player.is_active === true,
            immunityUntil: player.immunity_until
          }))
          .sort((a, b) => (a.position ?? 9999) - (b.position ?? 9999));
        setLadderData(transformed);
      } else {
        setLadderData([]);
        setMessage('Failed to load ladder data');
      }
    } catch (error) {
      console.error('Error loading ladder data:', error);
      setMessage('Error loading ladder data');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = () => {
    setMessage('Import is off. A sheet pasted here would replace live ladder ranks. Nothing was changed.');
  };

  const handleUpdatePositions = async () => {
    setMessage('This list is the live ladder. Change one player\'s rank from Ladder Player Admin. Bulk renumber on this screen is not switched yet.');
  };

  const exportToCSV = () => {
    const csvContent = [
      ['Position', 'Name', 'Email', 'FargoRate', 'Status'],
      ...ladderData.map(player => [
        player.position,
        `${player.firstName} ${player.lastName}`,
        player.email,
        player.fargoRate,
        player.isActive ? 'Active' : 'Inactive'
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedLadder}-ladder.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const openFargoUpdater = () => {
    setMessage('The old Fargo page is off. It writes the old database, not this ladder. Use Bulk Fargo Update or edit one player in Ladder Player Admin. Nothing was changed.');
  };

  // Match result functions
  const handleMatchInputChange = (e) => {
    const { name, value } = e.target;
    setMatchFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handlePlayer1Select = (e) => {
    const playerId = e.target.value;
    const player = ladderData.find(p => p._id === playerId);
    if (player) {
      setMatchFormData(prev => ({
        ...prev,
        player1Id: playerId,
        player1Name: `${player.firstName} ${player.lastName}`,
        player1Position: player.position
      }));
    }
  };

  const handlePlayer2Select = (e) => {
    const playerId = e.target.value;
    const player = ladderData.find(p => p._id === playerId);
    if (player) {
      setMatchFormData(prev => ({
        ...prev,
        player2Id: playerId,
        player2Name: `${player.firstName} ${player.lastName}`,
        player2Position: player.position
      }));
    }
  };

  const handleWinnerSelect = (e) => {
    const winnerId = e.target.value;
    setMatchFormData(prev => ({
      ...prev,
      winnerId
    }));
  };

  const submitMatchResult = async (e) => {
    e.preventDefault();
    
    if (!matchFormData.player1Id || !matchFormData.player2Id || !matchFormData.winnerId) {
      setMessage('Please select both players and a winner');
      return;
    }

    if (matchFormData.player1Id === matchFormData.player2Id) {
      setMessage('Players must be different');
      return;
    }

    try {
      setLoading(true);
      setMessage('');

      const created = await supabaseDataService.createMatch({
        player1Id: matchFormData.player1Id,
        player2Id: matchFormData.player2Id,
        ladderName: selectedLadder,
        matchType: 'challenge',
        matchDate: new Date(matchFormData.matchDate).toISOString(),
        raceLength: parseInt(String(matchFormData.matchFormat || '').replace(/\D/g, ''), 10) || 5,
        gameType: '9-ball',
        location: matchFormData.location,
        notes: matchFormData.notes
      });

      if (!created.success || !created.data?.id) {
        setMessage(`Match recording failed: ${created.error || 'Could not create the match'}`);
        return;
      }

      const scored = await supabaseDataService.updateMatchStatus(
        created.data.id,
        'completed',
        { winnerId: matchFormData.winnerId },
        matchFormData.score,
        matchFormData.notes,
        new Date(matchFormData.matchDate).toISOString()
      );

      if (!scored.success) {
        await supabaseDataService.deleteMatch(created.data.id);
        setMessage(`Match recording failed: ${scored.error || 'Could not save the result'}`);
        return;
      }

      if (scored.success) {
        setMessage('Match result recorded successfully!');
        setShowMatchForm(false);
        setMatchFormData({
          player1Id: '',
          player1Name: '',
          player1Position: '',
          player2Id: '',
          player2Name: '',
          player2Position: '',
          winnerId: '',
          score: '',
          matchDate: new Date().toISOString().split('T')[0],
          matchFormat: 'best-of-5',
          location: '',
          notes: ''
        });
        loadLadderData();
      }
    } catch (error) {
      console.error('Error recording match result:', error);
      setMessage('Error recording match result');
    } finally {
      setLoading(false);
    }
  };

  const toHistoryRow = (match) => {
    const playedOn = match.match_date || match.scheduled_date || null;
    const playedDate = playedOn ? new Date(playedOn) : null;
    const dateInput = playedDate && !isNaN(playedDate.getTime()) ? playedDate.toISOString().split('T')[0] : '';
    return {
      id: match.id,
      matchDate: playedOn,
      score: match.score || '',
      matchFormat: match.race_length ? `race-to-${match.race_length}` : (match.match_type || 'N/A'),
      location: match.location || '',
      verificationStatus: match.status || 'recorded',
      notes: match.notes || '',
      status: match.status || 'completed',
      raceLength: match.race_length || 5,
      gameType: match.game_type || '9-ball',
      completedDate: dateInput,
      winner: {
        id: match.winner_id,
        name: match.winner_name || 'N/A',
        position: match.winner_position
      },
      loser: {
        id: match.loser_id,
        name: match.loser_name || 'N/A',
        position: match.loser_position
      },
      player1: { id: match.winner_id, name: match.winner_name || 'N/A' },
      player2: { id: match.loser_id, name: match.loser_name || 'N/A' }
    };
  };

  const loadMatchHistory = async () => {
    try {
      setLoading(true);
      const result = await supabaseDataService.getAllMatchesForLadder(selectedLadder);
      if (result.success) {
        setMatchHistory((result.matches || []).map(toHistoryRow));
      } else {
        setMessage('Failed to load match history');
      }
    } catch (error) {
      console.error('Error loading match history:', error);
      setMessage('Error loading match history');
    } finally {
      setLoading(false);
    }
  };

  // Handle editing a match. This updates the match record only and does not move ladder ranks.
  const handleEditMatch = (match) => {
    setEditingMatch(match);
    setEditMatchFormData({
      winner: match.winner?.id || '',
      score: match.score || '',
      notes: match.notes || '',
      adminNotes: '',
      completedDate: match.completedDate || '',
      scheduledDate: match.completedDate || '',
      venue: match.location || '',
      entryFee: 0,
      raceLength: match.raceLength || 5,
      gameType: match.gameType || '9-ball',
      tableSize: '7-foot',
      status: match.status || 'scheduled'
    });
    setShowEditMatchForm(true);
  };

  // Handle deleting a match
  const handleDeleteMatch = (match) => {
    setMatchToDelete(match);
    setShowDeleteConfirm(true);
  };

  // Confirm delete match
  const confirmDeleteMatch = async () => {
    if (!matchToDelete) return;
    
    try {
      setLoading(true);
      const result = await supabaseDataService.deleteMatch(matchToDelete.id);

      if (result.success) {
        setMessage('Match deleted. Ladder ranks were not changed.');
        await loadMatchHistory();
      } else {
        setMessage(`Failed to delete match: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error deleting match:', error);
      setMessage('Error deleting match');
    } finally {
      setLoading(false);
      setShowDeleteConfirm(false);
      setMatchToDelete(null);
    }
  };

  // Handle edit match form submission
  const handleEditMatchSubmit = async (e) => {
    e.preventDefault();
    
    if (!editingMatch) return;
    
    try {
      setLoading(true);
      const player1 = editingMatch.player1;
      const player2 = editingMatch.player2;
      const winnerId = editMatchFormData.winner;
      const winner = winnerId === player2?.id ? player2 : player1;
      const loser = winnerId === player2?.id ? player1 : player2;
      const result = await supabaseDataService.updateMatch(editingMatch.id, {
        winner_id: winner?.id,
        winner_name: winner?.name,
        loser_id: loser?.id,
        loser_name: loser?.name,
        score: editMatchFormData.score,
        notes: editMatchFormData.notes,
        status: editMatchFormData.status,
        location: editMatchFormData.venue,
        race_length: editMatchFormData.raceLength ? parseInt(editMatchFormData.raceLength, 10) : undefined,
        game_type: editMatchFormData.gameType,
        match_date: editMatchFormData.completedDate || editMatchFormData.scheduledDate || undefined
      });

      if (result.success) {
        setMessage('Match updated. Ladder ranks were not changed.');
        setShowEditMatchForm(false);
        setEditingMatch(null);
        await loadMatchHistory();
      } else {
        setMessage(`Failed to update match: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error updating match:', error);
      setMessage('Error updating match');
    } finally {
      setLoading(false);
    }
  };

  // Handle edit form input changes
  const handleEditFormChange = (e) => {
    const { name, value } = e.target;
    setEditMatchFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  return (
    <div className="ladder-management">
      <div className="management-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2>Ladder Management</h2>
            <p>Live ladder. Sheet import is off so ranks stay as they are.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/ladder')}
            className="ladder-management-back-btn"
            style={{
              padding: '8px 14px',
              borderRadius: '6px',
              border: '1px solid rgba(139, 92, 246, 0.5)',
              background: 'rgba(139, 92, 246, 0.2)',
              color: '#e2e8f0',
              cursor: 'pointer',
              fontWeight: '600',
              whiteSpace: 'nowrap'
            }}
          >
            ← Return to Ladder Home
          </button>
        </div>
      </div>

      {/* Ladder Selection */}
      <div className="ladder-selector">
        <label>Select Ladder:</label>
        <select 
          value={selectedLadder} 
          onChange={(e) => setSelectedLadder(e.target.value)}
        >
          {ladders.map(ladder => (
            <option key={ladder.name} value={ladder.name}>
              {ladder.displayName}
            </option>
          ))}
        </select>
      </div>

      {/* Import Section */}
      <div className="import-section">
        <h3>Import Data from Google Sheets</h3>
        <div className="import-instructions">
          <p><strong>Import is off.</strong> This page shows the live ladder. Sending a sheet would replace those ranks, so the button does not upload anything.</p>
          
          <div className="import-mode-selector">
            <label>
              <input
                type="radio"
                value="csv"
                checked={importMode === 'csv'}
                onChange={(e) => setImportMode(e.target.value)}
              />
              CSV Format (from Google Sheets)
            </label>
            <label>
              <input
                type="radio"
                value="json"
                checked={importMode === 'json'}
                onChange={(e) => setImportMode(e.target.value)}
              />
              JSON Format
            </label>
          </div>
          
          {importMode === 'csv' ? (
            <div>
              <p><strong>Expected CSV format:</strong></p>
              <pre>{getSampleCSV()}</pre>
              <p>Supported columns: Position, Name, Email, FargoRate</p>
            </div>
          ) : (
            <div>
              <p><strong>Expected JSON format:</strong></p>
              <pre>{`[
  {
    "firstName": "John",
    "lastName": "Doe", 
    "email": "john@example.com",
    "fargoRate": 485,
    "position": 1
  }
]`}</pre>
            </div>
          )}
        </div>
        
        <div className="import-form">
          <textarea
            value={importData}
            onChange={(e) => setImportData(e.target.value)}
            placeholder={importMode === 'csv' ? "Paste your CSV data here..." : "Paste your JSON data here..."}
            rows={10}
          />
          <button 
            onClick={handleImport} 
            disabled={loading || !importData.trim()}
            className="import-btn"
          >
            Import is off
          </button>
        </div>
      </div>

      {/* Current Ladder Data */}
      <div className="ladder-data-section">
        <div className="section-header">
          <h3>Current {ladders.find(l => l.name === selectedLadder)?.displayName} Ladder</h3>
          <div className="action-buttons">
            <button onClick={exportToCSV} className="export-btn">
              Export to CSV
            </button>
            <button onClick={handleUpdatePositions} disabled={loading} className="update-btn">
              {loading ? 'Updating...' : 'Update Positions'}
            </button>
            <button onClick={openFargoUpdater} className="fargo-btn">
              Fargo page is off
            </button>
            <button onClick={() => setShowTvLinksModal(true)} className="fargo-btn" style={{ background: 'linear-gradient(135deg, #6d28d9, #8b5cf6)' }}>
              📺 TV Displays
            </button>
          </div>
        </div>

        {message && (
          <div className={`message ${message.includes('Error') ? 'error' : 'success'}`}>
            {message}
          </div>
        )}

        {loading ? (
          <div className="loading">Loading ladder data...</div>
        ) : (
          <div className="ladder-table">
            <table>
              <thead>
                <tr>
                  <th>Position</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>FargoRate</th>
                  <th>Status</th>
                  <th>Immunity</th>
                </tr>
              </thead>
              <tbody>
                {ladderData.map((player, index) => (
                  <tr key={player._id || index}>
                    <td>{player.position}</td>
                    <td>{player.firstName} {player.lastName}</td>
                    <td>{player.email}</td>
                    <td>{player.fargoRate}</td>
                    <td>
                      <span className={`status ${player.isActive ? 'active' : 'inactive'}`}>
                        {player.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {player.immunityUntil ? 
                        formatDateForDisplay(player.immunityUntil) : 
                        'None'
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            
            {ladderData.length === 0 && (
              <div className="no-data">
                No players found in this ladder.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Match Result Management Section */}
      <div className="match-management-section">
        <div className="section-header">
          <h3>Match Result Management</h3>
          <div className="action-buttons">
            <button 
              onClick={() => setShowMatchForm(true)} 
              className="add-match-btn"
              disabled={ladderData.length < 2}
            >
              Report Match Result
            </button>
            <button 
              onClick={() => {
                setShowMatchHistory(!showMatchHistory);
                if (!showMatchHistory) {
                  loadMatchHistory();
                }
              }} 
              className="view-history-btn"
            >
              {showMatchHistory ? 'Hide Match History' : 'View Match History'}
            </button>
          </div>
        </div>

        {ladderData.length < 2 && (
          <div className="message warning">
            Need at least 2 players on the ladder to report match results.
          </div>
        )}

        {/* Match Result Form */}
        {showMatchForm && (
          <div className="match-form-overlay">
            <div className="match-form">
              <h4>Report Match Result</h4>
              <form onSubmit={submitMatchResult}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Player 1:</label>
                    <select 
                      value={matchFormData.player1Id} 
                      onChange={handlePlayer1Select}
                      required
                    >
                      <option value="">Select Player 1</option>
                      {ladderData.map(player => (
                        <option key={player._id} value={player._id}>
                          #{player.position} - {player.firstName} {player.lastName}
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="form-group">
                    <label>Player 2:</label>
                    <select 
                      value={matchFormData.player2Id} 
                      onChange={handlePlayer2Select}
                      required
                    >
                      <option value="">Select Player 2</option>
                      {ladderData.map(player => (
                        <option key={player._id} value={player._id}>
                          #{player.position} - {player.firstName} {player.lastName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Winner:</label>
                    <select 
                      value={matchFormData.winnerId} 
                      onChange={handleWinnerSelect}
                      required
                    >
                      <option value="">Select Winner</option>
                      {matchFormData.player1Id && (
                        <option value={matchFormData.player1Id}>
                          {matchFormData.player1Name}
                        </option>
                      )}
                      {matchFormData.player2Id && (
                        <option value={matchFormData.player2Id}>
                          {matchFormData.player2Name}
                        </option>
                      )}
                    </select>
                  </div>
                  
                  <div className="form-group">
                    <label>Score:</label>
                    <input
                      type="text"
                      name="score"
                      value={matchFormData.score}
                      onChange={handleMatchInputChange}
                      placeholder="e.g., 3-1, 5-3"
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Match Date:</label>
                    <input
                      type="date"
                      name="matchDate"
                      value={matchFormData.matchDate}
                      onChange={handleMatchInputChange}
                      required
                    />
                  </div>
                  
                  <div className="form-group">
                    <label>Match Format:</label>
                    <select
                      name="matchFormat"
                      value={matchFormData.matchFormat}
                      onChange={handleMatchInputChange}
                      required
                    >
                      <option value="best-of-3">Best of 3</option>
                      <option value="best-of-5">Best of 5</option>
                      <option value="best-of-7">Best of 7</option>
                      <option value="best-of-9">Best of 9</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Location:</label>
                    <input
                      type="text"
                      name="location"
                      value={matchFormData.location}
                      onChange={handleMatchInputChange}
                      placeholder="Pool hall or venue"
                    />
                  </div>
                  
                  <div className="form-group">
                    <label>Notes:</label>
                    <input
                      type="text"
                      name="notes"
                      value={matchFormData.notes}
                      onChange={handleMatchInputChange}
                      placeholder="Optional match notes"
                    />
                  </div>
                </div>

                <div className="form-buttons">
                  <button 
                    type="submit" 
                    disabled={loading}
                    className="submit-btn"
                  >
                    {loading ? 'Recording...' : 'Record Match Result'}
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setShowMatchForm(false)}
                    className="cancel-btn"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Match Form */}
        {showEditMatchForm && editingMatch && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h3>Edit Match</h3>
              <form onSubmit={handleEditMatchSubmit}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Player 1:</label>
                    <input
                      type="text"
                      value={editingMatch.player1?.name || ''}
                      disabled
                    />
                  </div>
                  <div className="form-group">
                    <label>Player 2:</label>
                    <input
                      type="text"
                      value={editingMatch.player2?.name || ''}
                      disabled
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Winner:</label>
                    <select
                      name="winner"
                      value={editMatchFormData.winner}
                      onChange={handleEditFormChange}
                    >
                      <option value="">Select Winner</option>
                      <option value={editingMatch.player1?.id}>{editingMatch.player1?.name}</option>
                      <option value={editingMatch.player2?.id}>{editingMatch.player2?.name}</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Score:</label>
                    <input
                      type="text"
                      name="score"
                      value={editMatchFormData.score}
                      onChange={handleEditFormChange}
                      placeholder="e.g., 3-1"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Status:</label>
                    <select
                      name="status"
                      value={editMatchFormData.status}
                      onChange={handleEditFormChange}
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="forfeited">Forfeited</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Completed Date:</label>
                    <input
                      type="date"
                      name="completedDate"
                      value={editMatchFormData.completedDate}
                      onChange={handleEditFormChange}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Venue:</label>
                    <input
                      type="text"
                      name="venue"
                      value={editMatchFormData.venue}
                      onChange={handleEditFormChange}
                      placeholder="Pool hall or venue"
                    />
                  </div>
                  <div className="form-group">
                    <label>Entry Fee:</label>
                    <input
                      type="number"
                      name="entryFee"
                      value={editMatchFormData.entryFee}
                      onChange={handleEditFormChange}
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Race Length:</label>
                    <input
                      type="number"
                      name="raceLength"
                      value={editMatchFormData.raceLength}
                      onChange={handleEditFormChange}
                      min="1"
                    />
                  </div>
                  <div className="form-group">
                    <label>Game Type:</label>
                    <select
                      name="gameType"
                      value={editMatchFormData.gameType}
                      onChange={handleEditFormChange}
                    >
                      <option value="8-ball">8-ball</option>
                      <option value="9-ball">9-ball</option>
                      <option value="10-ball">10-ball</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Table Size:</label>
                    <select
                      name="tableSize"
                      value={editMatchFormData.tableSize}
                      onChange={handleEditFormChange}
                    >
                      <option value="7-foot">7-foot</option>
                      <option value="9-foot">9-foot</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Scheduled Date:</label>
                    <input
                      type="date"
                      name="scheduledDate"
                      value={editMatchFormData.scheduledDate}
                      onChange={handleEditFormChange}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Notes:</label>
                    <textarea
                      name="notes"
                      value={editMatchFormData.notes}
                      onChange={handleEditFormChange}
                      placeholder="Match notes"
                      rows="3"
                    />
                  </div>
                  <div className="form-group">
                    <label>Admin Notes:</label>
                    <textarea
                      name="adminNotes"
                      value={editMatchFormData.adminNotes}
                      onChange={handleEditFormChange}
                      placeholder="Admin-only notes"
                      rows="3"
                    />
                  </div>
                </div>

                <div className="form-buttons">
                  <button 
                    type="submit" 
                    disabled={loading}
                    className="submit-btn"
                  >
                    {loading ? 'Updating...' : 'Update Match'}
                  </button>
                  <button 
                    type="button" 
                    onClick={() => {
                      setShowEditMatchForm(false);
                      setEditingMatch(null);
                    }}
                    className="cancel-btn"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Confirmation Dialog */}
        {showDeleteConfirm && matchToDelete && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h3>Confirm Delete Match</h3>
              <p>Are you sure you want to delete this match?</p>
              <div className="match-details">
                <p><strong>Players:</strong> {matchToDelete.winner?.name} vs {matchToDelete.loser?.name}</p>
                <p><strong>Score:</strong> {matchToDelete.score}</p>
                <p><strong>Date:</strong> {formatDateForDisplay(matchToDelete.matchDate)}</p>
              </div>
              <p className="warning-text">⚠️ This action cannot be undone and will reverse any position changes.</p>
              <div className="form-buttons">
                <button 
                  onClick={confirmDeleteMatch}
                  disabled={loading}
                  className="delete-btn"
                >
                  {loading ? 'Deleting...' : 'Delete Match'}
                </button>
                <button 
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setMatchToDelete(null);
                  }}
                  className="cancel-btn"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Match History */}
        {showMatchHistory && (
          <div className="match-history-section">
            <h4>Match History</h4>
            {matchHistory.length === 0 ? (
              <div className="no-data">No matches recorded yet.</div>
            ) : (
              <div className="match-history-table">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Winner</th>
                      <th>Loser</th>
                      <th>Score</th>
                      <th>Format</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchHistory.map((match, index) => (
                      <tr key={match.id || index}>
                        <td>{formatDateForDisplay(match.matchDate)}</td>
                        <td>
                          <strong>{match.winner?.name || 'N/A'}</strong>
                          {match.winner?.position != null ? ` (#${match.winner.position})` : ''}
                        </td>
                        <td>
                          {match.loser?.name || 'N/A'}
                          {match.loser?.position != null ? ` (#${match.loser.position})` : ''}
                        </td>
                        <td>{match.score}</td>
                        <td>{match.matchFormat || 'N/A'}</td>
                        <td>{match.location || 'N/A'}</td>
                        <td>
                          <span className={`status ${match.verificationStatus}`}>
                            {match.verificationStatus}
                          </span>
                        </td>
                        <td>
                          <div className="match-actions">
                            <button 
                              className="edit-btn"
                              onClick={() => handleEditMatch(match)}
                              title="Edit Match"
                            >
                              ✏️
                            </button>
                            <button 
                              className="delete-btn"
                              onClick={() => handleDeleteMatch(match)}
                              title="Delete Match"
                            >
                              🗑️
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* TV display links modal - portaled to body so it centers on viewport */}
      {showTvLinksModal && createPortal(
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000
          }}
          onClick={() => setShowTvLinksModal(false)}
        >
          <div
            style={{
              background: 'linear-gradient(180deg, #1a1a2e 0%, #0f0f18 100%)',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '480px',
              width: '90%',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(139, 92, 246, 0.3)',
              border: '1px solid rgba(139, 92, 246, 0.3)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px 0', color: '#fff', fontSize: '1.35rem' }}>📺 TV Display Links</h3>
            <p style={{ margin: '0 0 16px 0', color: '#b8b8d0', fontSize: '0.9rem' }}>
              Open these links on a TV or kiosk (no login). Copy link then open on the TV browser.
            </p>
            <div
              style={{
                marginBottom: '18px',
                padding: '12px 14px',
                background: 'rgba(139,92,246,0.12)',
                borderRadius: '8px',
                border: '1px solid rgba(139,92,246,0.28)'
              }}
            >
              <label htmlFor="tvTickerSpeedSelectMgmt" style={{ display: 'block', color: '#e2e8f0', fontSize: '0.85rem', fontWeight: 'bold', marginBottom: '8px' }}>
                TV match ticker speed
              </label>
              <select
                id="tvTickerSpeedSelectMgmt"
                value={tvTickerDraftSec}
                onChange={(e) => {
                  const v = setLadderTvTickerDurationSec(Number(e.target.value));
                  setTvTickerDraftSec(v);
                }}
                style={{
                  width: '100%',
                  maxWidth: '320px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255,255,255,0.25)',
                  background: 'rgba(0,0,0,0.35)',
                  color: '#fff',
                  fontSize: '0.9rem',
                  cursor: 'pointer'
                }}
              >
                {LADDER_TV_TICKER_PRESET_SECS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}s per loop ({sec <= 22 ? 'faster' : sec >= 56 ? 'slower' : 'medium'})
                  </option>
                ))}
              </select>
              <p style={{ margin: '10px 0 0 0', color: '#94a3b8', fontSize: '0.75rem', lineHeight: 1.45 }}>
                Saved in this browser for preview. Links below include <code style={{ color: '#c4b5fd' }}>tickerSec</code> so each TV uses that speed without controls on screen. Open TVs already running update if they use the same browser storage, or reload after copying a new link.
              </p>
            </div>
            {['16:9', '9x16'].map((layout) => {
              const is916 = layout === '9x16';
              const tickerQs = `tickerSec=${encodeURIComponent(String(tvTickerDraftSec))}`;
              const baseUrl = is916
                ? `${PUBLIC_APP_URL}#/ladder-tv?layout=9x16&${tickerQs}`
                : `${PUBLIC_APP_URL}#/ladder-tv?${tickerQs}`;
              return (
                <div key={layout} style={{ marginBottom: '16px' }}>
                  <div style={{ color: '#aaa', fontSize: '0.8rem', marginBottom: '6px', fontWeight: 'bold' }}>
                    {is916 ? '9:16 Portrait' : '16:9 Landscape'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <a href={baseUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#8b5cf6', wordBreak: 'break-all', fontSize: '0.85rem', flex: '1 1 200px' }}>{baseUrl}</a>
                      <button type="button" onClick={() => { navigator.clipboard.writeText(baseUrl); setTvLinkCopiedKey(`main-${layout}`); setTimeout(() => setTvLinkCopiedKey(null), 2000); }} style={{ flexShrink: 0, padding: '6px 12px', background: 'rgba(139,92,246,0.5)', color: '#fff', border: '1px solid rgba(139,92,246,0.7)', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem' }}>{tvLinkCopiedKey === `main-${layout}` ? '✓ Copied!' : 'Copy'}</button>
                    </div>
                    {ladders.map((ladder) => {
                      const tvUrl = is916
                        ? `${PUBLIC_APP_URL}#/ladder-tv?ladder=${encodeURIComponent(ladder.name)}&layout=9x16&${tickerQs}`
                        : `${PUBLIC_APP_URL}#/ladder-tv?ladder=${encodeURIComponent(ladder.name)}&${tickerQs}`;
                      const key = `${ladder.name}-${layout}`;
                      return (
                        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ color: '#888', fontSize: '0.75rem', width: '90px', flexShrink: 0 }}>{ladder.displayName}</span>
                          <a href={tvUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#8b5cf6', wordBreak: 'break-all', fontSize: '0.85rem', flex: '1 1 180px' }}>{tvUrl}</a>
                          <button type="button" onClick={() => { navigator.clipboard.writeText(tvUrl); setTvLinkCopiedKey(key); setTimeout(() => setTvLinkCopiedKey(null), 2000); }} style={{ flexShrink: 0, padding: '6px 12px', background: 'rgba(139,92,246,0.5)', color: '#fff', border: '1px solid rgba(139,92,246,0.7)', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem' }}>{tvLinkCopiedKey === key ? '✓ Copied!' : 'Copy'}</button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <div style={{ marginTop: '20px', textAlign: 'right' }}>
              <button
                type="button"
                onClick={() => setShowTvLinksModal(false)}
                style={{
                  padding: '8px 20px',
                  background: 'rgba(139, 92, 246, 0.4)',
                  color: '#fff',
                  border: '1px solid rgba(139, 92, 246, 0.6)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.9rem'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default LadderManagement;
