/**
 * Client side of online Save & pause.
 * Public challenge tables: leaving forfeits, so Save & pause asks to confirm that.
 * Private matches: asks the opponent to agree, stores the signed copy, and
 * resumes saved matches from the online lobby.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SAVED_PRIVATE_MATCHES_EVENT,
  listSavedPrivateMatches,
  removeSavedPrivateMatch,
  storeSavedPrivateMatch
} from './savedPrivateMatches.js';

const ERROR_TEXT = {
  'public-table-leave-forfeits': 'Public challenge matches cannot be saved. Leaving one counts as a forfeit.',
  'opponent-not-connected': 'Your opponent needs to be connected before you can ask to save and pause.',
  'unstable-lifecycle': 'Wait until the balls stop moving, then try Save & pause again.',
  'not-resumable': 'This match has finished, so there is nothing to save.',
  'pause-not-available': 'This match cannot be paused right now.',
  'pause-already-requested': 'A save request is already waiting for an answer.',
  'saved-match-signing-unavailable': 'The match server cannot save matches right now.',
  'invalid-saved-match': 'This saved match could not be verified. It may have been changed or saved by a different server.',
  'not-a-saved-player': 'This saved match belongs to different players.',
  'saved-match-ended': 'This saved match has already ended.',
  'room-capacity': 'The match server is full right now. Try resuming again shortly.'
};

function errorText(reason) {
  return ERROR_TEXT[reason] || 'Could not save the match right now. Try again in a moment.';
}

export default function usePrivateMatchPause({ clientRef, myUserId, isPublic, spectator, onExit }) {
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const [savedList, setSavedList] = useState([]);
  const pausedExitRef = useRef(false);
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const publicRef = useRef(isPublic);
  publicRef.current = isPublic;
  const userIdRef = useRef(myUserId);
  userIdRef.current = myUserId;

  const refreshList = useCallback(() => {
    setSavedList(listSavedPrivateMatches(userIdRef.current));
  }, []);

  useEffect(() => {
    refreshList();
    window.addEventListener(SAVED_PRIVATE_MATCHES_EVENT, refreshList);
    window.addEventListener('storage', refreshList);
    return () => {
      window.removeEventListener(SAVED_PRIVATE_MATCHES_EVENT, refreshList);
      window.removeEventListener('storage', refreshList);
    };
  }, [refreshList, myUserId]);

  const send = useCallback((msg) => {
    try {
      clientRef.current?.send(msg);
      return true;
    } catch {
      setNotice('Not connected to the match server. Try again in a moment.');
      return false;
    }
  }, [clientRef]);

  const handleMessage = useCallback((msg) => {
    switch (msg?.type) {
      case 'pause.requested':
        setDialog(msg.byUserId === userIdRef.current
          ? { kind: 'waiting-answer', name: null }
          : { kind: 'incoming', name: msg.byName || 'Your opponent' });
        return true;
      case 'pause.store': {
        const stored = storeSavedPrivateMatch(msg.token);
        send({ type: 'pause.stored', saveId: msg.saveId, ok: stored.ok });
        if (stored.ok) setDialog({ kind: 'saving' });
        else setNotice('This browser could not store the saved match, so the match was not paused.');
        return true;
      }
      case 'pause.saved':
        storeSavedPrivateMatch(msg.token);
        pausedExitRef.current = true;
        setDialog(null);
        onExitRef.current?.();
        return true;
      case 'pause.updated':
        storeSavedPrivateMatch(msg.token);
        return true;
      case 'pause.discard':
      case 'pause.cleared':
        removeSavedPrivateMatch(msg.roomId);
        if (msg.type === 'pause.discard') setDialog(null);
        return true;
      case 'pause.declined':
        setDialog(null);
        setNotice(msg.byUserId === userIdRef.current
          ? 'You declined to save and pause. The match continues.'
          : 'Your opponent declined to save and pause. The match continues.');
        return true;
      case 'pause.cancelled':
        setDialog((prev) => (prev && ['waiting-answer', 'incoming', 'saving'].includes(prev.kind) ? null : prev));
        if (msg.reason === 'save-not-stored') {
          setNotice('The match could not be stored on both devices, so it was not paused. The match continues.');
        } else if (msg.reason === 'player-disconnected') {
          setNotice('The save request ended because a player disconnected. The match continues.');
        }
        return true;
      case 'pause.waiting':
        setDialog((prev) => (prev?.kind === 'paused-waiting' ? prev : { kind: 'paused-waiting' }));
        return true;
      case 'pause.resumed':
        pausedExitRef.current = false;
        setDialog(null);
        setNotice('');
        return true;
      case 'pause.resume.result':
        if (!msg.ok) {
          setDialog(null);
          setNotice(errorText(msg.reason));
          if (msg.reason === 'saved-match-ended') removeSavedPrivateMatch(msg.roomId);
        } else if (msg.waiting) {
          setDialog({ kind: 'resume-waiting' });
        }
        return true;
      case 'pause.error':
        setDialog((prev) => (prev?.kind === 'confirm-private' ? null : prev));
        setNotice(errorText(msg.reason));
        return true;
      case 'match.forfeit':
        if (msg.room?.roomId) removeSavedPrivateMatch(msg.roomId);
        return false;
      case 'room.joined':
        if (msg.room?.paused) setDialog({ kind: 'paused-waiting' });
        return false;
      default:
        return false;
    }
  }, [send]);

  /** Game menu → Save & pause during an online match. */
  const openFromMenu = useCallback(() => {
    setNotice('');
    if (spectator) return;
    setDialog({ kind: publicRef.current ? 'confirm-public' : 'confirm-private' });
  }, [spectator]);

  const requestSave = useCallback(() => {
    setDialog({ kind: 'waiting-answer' });
    send({ type: 'pause.request' });
  }, [send]);

  const answer = useCallback((accept) => {
    send({ type: 'pause.respond', accept: Boolean(accept) });
    setDialog(accept ? { kind: 'saving' } : null);
  }, [send]);

  const cancelResume = useCallback(() => {
    send({ type: 'pause.resume_cancel' });
    setDialog(null);
  }, [send]);

  const resumeSaved = useCallback((entry) => {
    if (!entry?.token) return;
    setNotice('');
    if (send({ type: 'pause.resume', token: entry.token })) {
      setDialog({ kind: 'resume-waiting' });
    }
  }, [send]);

  const discardSaved = useCallback((entry) => {
    if (!entry?.roomId) return;
    if (!window.confirm('Remove this saved online match from this browser?')) return;
    removeSavedPrivateMatch(entry.roomId);
  }, []);

  return {
    dialog,
    setDialog,
    notice,
    setNotice,
    savedList,
    handleMessage,
    openFromMenu,
    requestSave,
    answer,
    resumeSaved,
    cancelResume,
    discardSaved,
    pausedExitRef,
    closeDialog: () => setDialog(null)
  };
}
