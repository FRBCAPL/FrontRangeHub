import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabaseDataService } from '@shared/services/services/supabaseDataService.js';
import styles from './PlayerManagement.module.css';

const emptyForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  division: '',
  locations: '',
  isApproved: true,
  isActive: true
};

function mapAdminUser(user) {
  const league = Array.isArray(user.league_profiles) ? user.league_profiles[0] : null;
  return {
    _id: user.id,
    firstName: user.first_name || '',
    lastName: user.last_name || '',
    email: user.email || '',
    phone: user.phone || '',
    division: league?.division || '',
    leagueProfileId: league?.id || null,
    locations: user.locations || '',
    isApproved: user.is_approved === true,
    isActive: user.is_active !== false,
    role: user.role || 'player'
  };
}

export default function PlayerManagement() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  const fetchPlayers = async () => {
    try {
      const result = await supabaseDataService.getAllUsersForAdmin();
      if (result.success) {
        setPlayers((result.users || []).map(mapAdminUser));
      }
    } catch (error) {
      console.error('Error fetching unified players:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlayers();
  }, []);

  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Add new unified player
  const handleAddPlayer = async (e) => {
    e.preventDefault();
    try {
      const result = await supabaseDataService.createUser({
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        phone: formData.phone || null,
        locations: formData.locations || null,
        is_active: formData.isActive,
        is_approved: formData.isApproved,
        is_pending_approval: !formData.isApproved,
        role: 'player'
      });
      if (result.success) {
        setShowAddForm(false);
        setFormData(emptyForm);
        fetchPlayers();
        alert('Player added successfully!');
      } else {
        alert('Error adding player: ' + (result.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error adding player:', error);
      alert('Error adding player');
    }
  };

  // Update existing unified player
  const handleUpdatePlayer = async (e) => {
    e.preventDefault();
    try {
      const result = await supabaseDataService.updateUser(editingPlayer._id, {
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        phone: formData.phone || null,
        locations: formData.locations || null,
        is_active: formData.isActive,
        is_approved: formData.isApproved,
        is_pending_approval: !formData.isApproved
      });
      let divisionWarning = '';
      if (result.success && editingPlayer.leagueProfileId) {
        const divisionResult = await supabaseDataService.updateLeagueDivision(
          editingPlayer.leagueProfileId,
          formData.division
        );
        if (!divisionResult.success) {
          divisionWarning = divisionResult.error || 'Unknown error';
        }
      }
      if (result.success) {
        setEditingPlayer(null);
        setFormData(emptyForm);
        fetchPlayers();
        alert(divisionWarning
          ? 'Player saved, but the division was not updated: ' + divisionWarning
          : 'Player updated successfully!');
      } else {
        alert('Error updating player: ' + (result.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error updating player:', error);
      alert('Error updating player');
    }
  };

  // Start editing a player
  const handleEditPlayer = (player) => {
    setEditingPlayer(player);
    setFormData({
      firstName: player.firstName || '',
      lastName: player.lastName || '',
      email: player.email || '',
      phone: player.phone || '',
      division: player.division || '',
      locations: player.locations || '',
      isApproved: player.isApproved === true,
      isActive: player.isActive !== false
    });
  };

  // Delete unified player
  const handleDeletePlayer = async (playerId) => {
    if (!confirm('Delete this live account? This cannot be undone.')) return;

    try {
      const result = await supabaseDataService.deleteAdminUser(playerId);
      if (result.success) {
        fetchPlayers();
        alert('Player deleted successfully!');
      } else {
        alert('Error deleting player: ' + (result.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error deleting player:', error);
      alert('Error deleting player');
    }
  };

  if (loading) {
    return <div className={styles.container}>Loading unified players...</div>;
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2>Unified Player Management</h2>
        <button 
          className={styles.addButton}
          onClick={() => setShowAddForm(true)}
        >
          Add New Player
        </button>
      </div>

      {/* Add Player Form */}
      {showAddForm && (
        <div className={styles.formOverlay}>
          <div className={styles.form}>
            <h3>Add New Unified Player</h3>
            <form onSubmit={handleAddPlayer}>
              <div className={styles.formRow}>
                <input
                  type="text"
                  name="firstName"
                  placeholder="First Name"
                  value={formData.firstName}
                  onChange={handleInputChange}
                  required
                />
                <input
                  type="text"
                  name="lastName"
                  placeholder="Last Name"
                  value={formData.lastName}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <input
                type="email"
                name="email"
                placeholder="Email"
                value={formData.email}
                onChange={handleInputChange}
                required
              />
              <input
                type="text"
                name="phone"
                placeholder="Phone"
                value={formData.phone}
                onChange={handleInputChange}
              />
              <input
                type="text"
                name="division"
                placeholder="Division"
                value={formData.division}
                onChange={handleInputChange}
              />
              <input
                type="text"
                name="locations"
                placeholder="Locations"
                value={formData.locations}
                onChange={handleInputChange}
              />
              <div className={styles.checkboxes}>
                <label>
                  <input
                    type="checkbox"
                    name="isApproved"
                    checked={formData.isApproved}
                    onChange={handleInputChange}
                  />
                  Approved
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="isActive"
                    checked={formData.isActive}
                    onChange={handleInputChange}
                  />
                  Active
                </label>
              </div>
              <div className={styles.formButtons}>
                <button type="submit">Add Player</button>
                <button type="button" onClick={() => setShowAddForm(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Player Form */}
      {editingPlayer && createPortal(
        <div className={styles.formOverlay}>
          <div className={styles.form}>
            <h3>Edit Unified Player: {editingPlayer.firstName} {editingPlayer.lastName}</h3>
            <form onSubmit={handleUpdatePlayer}>
              <div className={styles.formRow}>
                <input
                  type="text"
                  name="firstName"
                  placeholder="First Name"
                  value={formData.firstName}
                  onChange={handleInputChange}
                  required
                />
                <input
                  type="text"
                  name="lastName"
                  placeholder="Last Name"
                  value={formData.lastName}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <input
                type="email"
                name="email"
                placeholder="Email"
                value={formData.email}
                onChange={handleInputChange}
                required
              />
              <input
                type="text"
                name="phone"
                placeholder="Phone"
                value={formData.phone}
                onChange={handleInputChange}
              />
              <input
                type="text"
                name="division"
                placeholder="Division"
                value={formData.division}
                onChange={handleInputChange}
              />
              <input
                type="text"
                name="locations"
                placeholder="Locations"
                value={formData.locations}
                onChange={handleInputChange}
              />
              <div className={styles.checkboxes}>
                <label>
                  <input
                    type="checkbox"
                    name="isApproved"
                    checked={formData.isApproved}
                    onChange={handleInputChange}
                  />
                  Approved
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="isActive"
                    checked={formData.isActive}
                    onChange={handleInputChange}
                  />
                  Active
                </label>
              </div>
              <div className={styles.formButtons}>
                <button type="submit">Update Player</button>
                <button type="button" onClick={() => setEditingPlayer(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Players List */}
      <div className={styles.playersList}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Division</th>
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {players.map(player => (
              <tr key={player._id}>
                <td>{player.firstName} {player.lastName}</td>
                <td>{player.email}</td>
                <td>{player.phone}</td>
                <td>{player.division || '—'}</td>
                <td>{player.role || 'player'}</td>
                <td>
                  <span className={`${styles.status} ${player.isApproved ? styles.approved : styles.pending}`}>
                    {player.isApproved ? 'Approved' : 'Pending'}
                  </span>
                  <span className={`${styles.status} ${player.isActive ? styles.active : styles.inactive}`}>
                    {player.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>
                  <button 
                    className={styles.editButton}
                    onClick={() => handleEditPlayer(player)}
                  >
                    Edit
                  </button>
                  <button 
                    className={styles.deleteButton}
                    onClick={() => handleDeletePlayer(player._id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
