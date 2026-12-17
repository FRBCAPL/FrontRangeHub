import { useNavigate } from 'react-router-dom';

export default function LeagueScreensOff({ title = 'Singles league' }) {
  const navigate = useNavigate();

  return (
    <main className="main-app-content" style={{ color: '#faf6f6', padding: '1.5rem', maxWidth: 640, margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.4rem', marginBottom: '0.75rem' }}>{title}</h1>
      <p style={{ lineHeight: 1.5 }}>
        This screen no longer loads players, schedules, or standings from the old database.
        Ladder positions are not changed.
      </p>
      <button
        type="button"
        onClick={() => navigate('/ladder')}
        style={{
          marginTop: '1rem',
          background: '#e53e3e',
          color: '#fff',
          border: 'none',
          borderRadius: 8,
          padding: '0.7rem 1.2rem',
          fontWeight: 'bold',
          cursor: 'pointer'
        }}
      >
        Go to the ladder
      </button>
    </main>
  );
}
