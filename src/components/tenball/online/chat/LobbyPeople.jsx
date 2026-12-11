import React, { useState } from 'react';
import styles from './Chat.module.css';

/** "N here now" button that expands into the list of names in the lobby. */
export default function LobbyPeople({ online, people = [], selfName = '' }) {
  const [open, setOpen] = useState(false);
  const count = online ?? 1;
  const hidden = Math.max(0, count - people.length);
  return (
    <span className={styles.peopleWrap}>
      <button
        type="button"
        className={styles.peopleBtn}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={open ? 'Hide who is here' : 'Show who is here'}
      >
        {count} here now {open ? '▴' : '▾'}
      </button>
      {open && (
        <ul className={styles.peopleList} aria-label="People in the lobby">
          {people.length === 0 && <li className={styles.peopleEmpty}>Just you for now.</li>}
          {people.map((p, i) => (
            <li key={`${p.name}-${i}`} className={styles.person}>
              <span className={styles.personName}>{p.name}</span>
              {p.name === selfName && <span className={styles.personYou}>you</span>}
              {p.role === 'member'
                ? <span className={styles.role_player}>player</span>
                : <span className={styles.role_guest}>guest</span>}
            </li>
          ))}
          {hidden > 0 && <li className={styles.peopleEmpty}>+{hidden} more</li>}
        </ul>
      )}
    </span>
  );
}
