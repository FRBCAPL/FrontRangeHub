import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './PlayPoolLabMenu.module.css';

const LAB_LINKS = [
  { to: '/play-pool/renderers', label: 'Play 3D', adminOnly: true },
  { to: '/play-pool/3d', label: '3D testing', adminOnly: true },
  { to: '/play-pool/3d/game', label: '3D experiment', adminOnly: true },
  { to: '/play-pool/stroke-lab', label: 'Stroke Lab', adminOnly: false }
];

export default function PlayPoolLabMenu({ canAdmin = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const showStrokeLab = canAdmin || import.meta.env.DEV;
  const items = LAB_LINKS.filter((item) => (item.adminOnly ? canAdmin : showStrokeLab));

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!items.length) return null;

  return (
    <div className={styles.menu} ref={rootRef}>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Lab tools"
        onClick={() => setOpen((current) => !current)}
      >
        Lab
      </button>
      {open && (
        <div className={styles.panel} role="menu" aria-label="Lab tools">
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={styles.item}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
