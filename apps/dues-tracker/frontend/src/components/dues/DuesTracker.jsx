import { useEffect } from 'react';

/** Classic dues-tracker is retired — send everyone to the new Duezy app. */
const DuesTracker = () => {
  useEffect(() => {
    window.location.replace(`${window.location.origin}/duezy`);
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '1.1rem',
        background: '#0f1117',
        color: '#e0e7ff',
      }}
    >
      Opening Duezy…
    </div>
  );
};

export default DuesTracker;
