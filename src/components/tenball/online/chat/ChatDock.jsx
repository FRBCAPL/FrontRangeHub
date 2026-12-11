import React, { useEffect, useState } from 'react';
import { FaComments } from 'react-icons/fa';
import ChatPanel from './ChatPanel.jsx';
import { LobbyChatView } from './LobbyChat.jsx';
import { useLobbyChat, useLobbyViewing } from './LobbyChatContext.jsx';
import styles from './Chat.module.css';

const TAB_LABEL = { table: 'Table', lobby: 'Lobby' };

/**
 * Table + Lobby chat with tabs. The parent owns `open` and `tab` so the table
 * useChat can count unread only while the Table tab is actually showing.
 *  - `table`: { chat, displayName, canSend, cantSendHint } or null (offline games)
 *  - variant "docked": always visible beside the live table
 *  - variant "floating": toggle button; `popUp` opens the panel above the page bottom
 */
export default function ChatDock({
  table = null,
  variant = 'floating',
  popUp = false,
  open = false,
  onOpenChange,
  tab = 'table',
  onTabChange
}) {
  const lobby = useLobbyChat();
  const tabs = [table && 'table', lobby && 'lobby'].filter(Boolean);
  const active = tabs.includes(tab) ? tab : tabs[0];
  const visible = variant === 'docked' || open;
  const [toast, setToast] = useState(null);

  useLobbyViewing(visible && active === 'lobby');

  const tableLatest = table?.chat.latest;
  const lobbyLatest = lobby?.chat.latest;
  useEffect(() => {
    if (!tableLatest) return;
    if (!visible) setToast({ ...tableLatest, where: 'table' });
    table.chat.clearLatest();
  }, [tableLatest]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!lobbyLatest) return;
    if (!visible) setToast({ ...lobbyLatest, where: 'lobby' });
    lobby.chat.clearLatest();
  }, [lobbyLatest]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (visible) setToast(null);
  }, [visible]);

  if (!tabs.length) return null;

  const unreadOf = (id) => (id === 'table' ? table?.chat.unread : lobby?.chat.unread) || 0;
  const totalUnread = tabs.reduce((n, id) => n + unreadOf(id), 0);

  const head = tabs.length > 1 ? (
    <div className={styles.tabs} role="tablist" aria-label="Chat">
      {tabs.map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === active}
          className={`${styles.tab} ${id === active ? styles.tabActive : ''}`}
          onClick={() => onTabChange?.(id)}
        >
          {TAB_LABEL[id]}
          {id !== active && unreadOf(id) > 0 && <span className={styles.badge}>{unreadOf(id)}</span>}
        </button>
      ))}
    </div>
  ) : (
    <span className={styles.dockTitle}>{TAB_LABEL[active]} chat</span>
  );

  const body = active === 'table' ? (
    <ChatPanel
      chat={table.chat}
      displayName={table.displayName}
      showQuick
      canSend={table.canSend}
      cantSendHint={table.cantSendHint}
    />
  ) : (
    <LobbyChatView />
  );

  const stop = (e) => e.stopPropagation();

  if (variant === 'docked') {
    return (
      <section className={styles.docked} aria-label="Chat" onPointerDown={stop} onPointerUp={stop}>
        <div className={styles.dockHead}>{head}</div>
        {body}
      </section>
    );
  }

  return (
    <div
      className={`${styles.tableChat} ${popUp ? styles.popUp : ''}`}
      onPointerDown={stop}
      onPointerUp={stop}
    >
      <button
        type="button"
        className={popUp ? styles.popUpToggle : styles.toggle}
        onClick={() => onOpenChange?.(!open)}
        aria-expanded={open}
      >
        <FaComments aria-hidden="true" />
        Chat
        {!open && totalUnread > 0 && <span className={styles.badge}>{totalUnread}</span>}
      </button>
      {open && (
        <div className={styles.floating} role="dialog" aria-label="Chat">
          <div className={styles.floatingHead}>
            {head}
            <button type="button" className={styles.close} onClick={() => onOpenChange?.(false)} aria-label="Close chat">×</button>
          </div>
          {body}
        </div>
      )}
      {!open && toast && (
        <div className={styles.toast} role="status">
          {tabs.length > 1 && <span className={styles.toastWhere}>{TAB_LABEL[toast.where]} · </span>}
          <strong>{toast.name}:</strong> {toast.text}
        </div>
      )}
    </div>
  );
}
