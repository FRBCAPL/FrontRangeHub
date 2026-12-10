import React, { useEffect, useState } from 'react';
import { FaComments } from 'react-icons/fa';
import ChatPanel from './ChatPanel.jsx';
import styles from './Chat.module.css';

/**
 * Per-table chat. `chat` comes from useChat (owned by the lobby so history
 * survives switching between the waiting room and the live table).
 *  - variant "inline": waiting room / challenge-table panel
 *  - variant "floating": toggle above the live table, with a brief toast
 */
export default function TableChat({
  chat,
  open,
  onOpenChange,
  displayName,
  canSend,
  cantSendHint,
  variant = 'floating'
}) {
  const [toast, setToast] = useState(null);

  const { latest, clearLatest } = chat;
  useEffect(() => {
    if (!latest) return;
    if (!open) setToast(latest);
    clearLatest();
  }, [latest, open, clearLatest]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const panel = (
    <ChatPanel
      chat={chat}
      displayName={displayName}
      showQuick
      canSend={canSend}
      cantSendHint={cantSendHint}
    />
  );

  if (variant === 'inline') {
    return (
      <section className={styles.inline} aria-label="Table chat">
        <h3 className={styles.inlineTitle}>Table chat</h3>
        {panel}
      </section>
    );
  }

  if (variant === 'docked') {
    return (
      <section
        className={styles.docked}
        aria-label="Table chat"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
      >
        <h3 className={styles.inlineTitle}>Table chat</h3>
        {panel}
      </section>
    );
  }

  return (
    <div
      className={styles.tableChat}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={styles.toggle}
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
      >
        <FaComments aria-hidden="true" />
        Chat
        {chat.unread > 0 && !open && <span className={styles.badge}>{chat.unread}</span>}
      </button>
      {open && (
        <div className={styles.floating} role="dialog" aria-label="Table chat">
          <div className={styles.floatingHead}>
            <span>Table chat</span>
            <button type="button" className={styles.close} onClick={() => onOpenChange(false)} aria-label="Close chat">×</button>
          </div>
          {panel}
        </div>
      )}
      {!open && toast && (
        <div className={styles.toast} role="status">
          <strong>{toast.name}:</strong> {toast.text}
        </div>
      )}
    </div>
  );
}
