import React from 'react';

/**
 * Keeps hub chrome alive when the table / coin-flip subtree crashes.
 * Without this, an SPG render throw leaves only the app’s black #root background.
 */
export default class PlayPoolTableErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error: error || new Error('play-pool-table-crash') };
  }

  componentDidCatch(error, info) {
    const label = this.props.label || 'table';
    console.error(`[play-pool][${label}] UI crashed`, error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      const msg = this.state.error?.message || String(this.state.error);
      return (
        <div style={{ padding: '16px 8px', color: '#f5f5f5' }}>
          <p style={{ margin: '0 0 10px', color: '#ffab91' }}>
            The table failed to load.
          </p>
          <p style={{ margin: '0 0 14px', color: '#b0bec5', fontSize: '0.9rem' }}>
            {msg}
          </p>
          <button
            type="button"
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: 0,
              background: '#1e88e5',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            onClick={() => {
              this.setState({ error: null });
              if (typeof this.props.onRetry === 'function') this.props.onRetry();
            }}
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
