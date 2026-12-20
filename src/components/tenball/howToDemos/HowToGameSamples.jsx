import React, { useState } from 'react';
import ball1 from '../../../assets/ball1.svg';
import ball2 from '../../../assets/ball2.svg';
import ball3 from '../../../assets/ball3.svg';
import ball8 from '../../../assets/ball8.svg';
import ball9 from '../../../assets/ball9.svg';
import ball11 from '../../../assets/ball11.svg';
import game from '../SimplePoolGame.module.css';
import nav from '../TenBallTutorial.module.css';
import lobby from '../online/OnlinePrivateLobby.module.css';
import chat from '../online/chat/Chat.module.css';
import { ChallengePrompts, ChallengeStrip, ChallengeTablePanel } from '../online/ChallengeTableParts.jsx';
import HowToFelt, { SAMPLE_POCKETS } from './playSample/HowToFelt.jsx';
import styles from './HowToGameSamples.module.css';

const TRACK = [
  { id: 1, src: ball1 },
  { id: 2, src: ball2 },
  { id: 3, src: ball3 },
  { id: 8, src: ball8 },
  { id: 9, src: ball9 },
  { id: 11, src: ball11 }
];

const AIM = Math.atan2(126 - 150, 372 - 168);

export function HowToCallSample() {
  const [ball, setBall] = useState(null);
  const [pocket, setPocket] = useState(null);
  const pocketLabel = SAMPLE_POCKETS.find((item) => item.id === pocket)?.label;

  return (
    <div className={styles.stack}>
      <p className={styles.caption}>
        {ball && pocket
          ? `${ball}-ball in the ${pocketLabel}. Clear call empties it.`
          : 'Tap a ball in the tracker, then tap a pocket on the table.'}
      </p>
      <div className={game.callShotNotice}>
        {ball ? <img src={TRACK.find((item) => item.id === ball)?.src} alt="" className={game.callBadgeBall} /> : null}
        <strong>{ball ? `${ball}-ball` : 'Call your shot'}</strong>
        <span>
          {ball && pocket
            ? `in the ${pocketLabel}`
            : ball
              ? 'click a pocket'
              : 'pick a ball, then a pocket'}
        </span>
        {(ball || pocket) && (
          <button
            type="button"
            className={game.callClear}
            onClick={() => {
              setBall(null);
              setPocket(null);
            }}
          >
            Clear call
          </button>
        )}
      </div>
      <HowToFelt
        angle={AIM}
        locked
        aimable={false}
        pocketId={pocket}
        onPocket={(id) => ball && setPocket(id)}
      />
      <div className={game.ballTracker} aria-label="Balls remaining">
        {TRACK.map((item) => (
          <img
            key={item.id}
            src={item.src}
            alt={`${item.id}-ball`}
            draggable={false}
            className={[
              game.trackerBall,
              game.trackerBallCallable,
              ball === item.id ? game.trackerBallCalled : ''
            ].filter(Boolean).join(' ')}
            onClick={() => {
              setBall(item.id);
              setPocket(null);
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function HowToStatusSample() {
  const [foulOpen, setFoulOpen] = useState(true);

  return (
    <div className={styles.stack}>
      <p className={styles.caption}>
        Same scoreboard and ball tracker as the table. A foul opens this card — tap OK to clear it.
      </p>
      <div className={game.sessionBoardCompact} aria-label="Scoreboard">
        <span className={`${game.compactSeat} ${game.compactSeatOn}`}>Player 1</span>
        <span className={game.compactScore}>0–0</span>
        <span className={game.compactMid}>8-Ball · vs computer</span>
        <span className={game.compactSeat}>Computer</span>
        <span className={game.compactHint}>Player 1 to shoot</span>
      </div>
      <div className={game.sessionBoard} aria-label="Scoreboard">
        <div className={game.sessionSeatOn}>
          <div className={game.sessionSeatTop}>
            <span className={game.seatName}>Player 1</span>
            <span className={game.sessionGames}>0</span>
          </div>
          <div className={game.groupRow}>
            <span className={`${game.groupBadge} ${game.groupBadgeOpen}`}>Open table</span>
          </div>
          <div className={game.sessionSeatMeta}>
            <em>to shoot</em>
          </div>
        </div>
        <div className={game.sessionMid}>
          <span className={game.sessionGameType}>8-Ball</span>
          <span className={game.sessionLabel}>vs computer</span>
          <span className={game.sessionScoreLine}>0 – 0</span>
        </div>
        <div className={game.sessionSeat}>
          <div className={game.sessionSeatTop}>
            <span className={game.seatName}>Computer</span>
            <span className={game.sessionGames}>0</span>
          </div>
          <div className={game.sessionSeatMeta}>
            <span className={game.foulCount}>2 fouls — warning</span>
          </div>
        </div>
      </div>
      <div className={game.ballTracker} aria-label="Balls remaining">
        {TRACK.map((item) => (
          <img
            key={item.id}
            src={item.src}
            alt={item.id === 2 ? '2-ball pocketed' : `${item.id}-ball`}
            draggable={false}
            className={`${game.trackerBall}${item.id === 2 ? ` ${game.trackerBallMade}` : ''}`}
          />
        ))}
      </div>
      {foulOpen && (
        <div
          className={game.pushOutContent}
          style={{ position: 'relative', left: 'auto', top: 'auto', transform: 'none', width: '100%' }}
        >
          <h3 className={game.foulDialogTitle}>Foul</h3>
          <p>No ball pocketed — opponent has ball in hand.</p>
          <div className={game.pushOutButtons}>
            <button type="button" className={game.acceptButton} onClick={() => setFoulOpen(false)}>
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function HowToButtonsSample() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [note, setNote] = useState('These are the buttons under the table. Nothing here leaves the guide.');

  const say = (text) => {
    setMenuOpen(false);
    setNote(text);
  };

  return (
    <div className={styles.stack}>
      <p className={styles.caption}>{note}</p>
      <div className={nav.navigation}>
        <button type="button" className={nav.backButton} onClick={() => say('Back to Menu leaves the table and returns to Play Pool.')}>
          ← Back to Menu
        </button>
        <button type="button" className={nav.backButton} onClick={() => say('Game Tutorial opens that game’s rules.')}>
          Game Tutorial
        </button>
        <button type="button" className={nav.backButton} onClick={() => say('How to Play is this guide.')}>
          How to Play
        </button>
        <button type="button" className={nav.backButton} onClick={() => say('Chat opens lobby chat. Online, it also has a Table tab.')}>
          Chat
        </button>
        <div className={`${nav.gameMenuSlot} ${game.matchMenuWrap}`}>
          <button
            type="button"
            className={game.matchMenuButton}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            Game menu
          </button>
        </div>
      </div>
      {menuOpen && (
        <div
          className={`${game.matchMenu} ${styles.menuDrop}`}
          role="menu"
          style={{ position: 'static', left: 'auto', bottom: 'auto', width: '100%' }}
        >
          <button type="button" className={game.matchMenuPrimary} onClick={() => say('Save & pause stores the rack when the table is idle.')}>
            Save & pause
          </button>
          <button type="button" onClick={() => say('Reset game racks again and keeps the score.')}>
            Reset game
          </button>
          <button type="button" onClick={() => say('Reset match clears the score and flips for the break.')}>
            Reset match
          </button>
          <button type="button" onClick={() => say('Edit match changes the players and the format.')}>
            Edit match
          </button>
        </div>
      )}
    </div>
  );
}

export function HowToOnlineSample() {
  const [code, setCode] = useState('');
  const [ready, setReady] = useState(false);
  const room = code.trim().length >= 4;

  return (
    <div className={styles.lobby}>
      <p className={styles.caption}>Same create / join screen as Play Online. Nothing here opens a real room.</p>
      <section className={lobby.panel}>
        <h2 className={lobby.panelTitle}>Create a table</h2>
        <p className={lobby.panelHint}>Private match. Share the code, then both tap Ready.</p>
        <button
          type="button"
          className={lobby.primaryBtn}
          onClick={() => {
            setCode('FR4821');
            setReady(false);
          }}
        >
          {room ? 'Code FR-4821' : 'Create table'}
        </button>
      </section>
      <section className={`${lobby.panel} ${lobby.panelJoin}`}>
        <h2 className={lobby.panelTitle}>Have a code?</h2>
        <div className={lobby.joinRow}>
          <input
            className={lobby.codeInput}
            placeholder="CODE"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 8))}
          />
          <button type="button" className={lobby.joinBtn} onClick={() => setCode((value) => value || 'FR4821')}>
            Join
          </button>
        </div>
        {room && (
          <button
            type="button"
            className={ready ? lobby.readyBtnOn : lobby.readyBtn}
            onClick={() => setReady((value) => !value)}
          >
            {ready ? 'Ready' : 'Tap when ready'}
          </button>
        )}
      </section>
    </div>
  );
}

const PRACTICE_FORMAT = { type: 'single', breakRule: 'winner' };

function practiceRoom({ queue, youHold = false, pendingStart = null, status = 'waiting' }) {
  return {
    status,
    matchFormat: PRACTICE_FORMAT,
    seats: [
      { seat: 1, userId: 'alex', displayName: youHold ? 'You' : 'Alex' },
      { seat: 2, userId: pendingStart ? 'jordan' : null, displayName: pendingStart ? 'Jordan' : '' }
    ],
    challenge: {
      queue,
      streak: { count: 3, seat: 1 },
      lastResult: { winnerName: youHold ? 'You' : 'Alex', loserName: 'Sam' },
      pendingStart
    }
  };
}

export function HowToChallengeSample() {
  const [inLine, setInLine] = useState(false);
  const queue = [
    { ticket: 'jordan', displayName: 'Jordan' },
    ...(inLine ? [{ ticket: 'you', displayName: 'You' }] : [])
  ];
  const ct = {
    ticket: inLine ? 'you' : null,
    inLine,
    pending: false,
    notice: '',
    joinLine: () => setInLine(true),
    leaveLine: () => setInLine(false)
  };
  const room = practiceRoom({ queue });

  return (
    <div className={styles.lobby}>
      <p className={styles.caption}>The real challenge table. Join the line. Nothing here opens a live table.</p>
      <ChallengeStrip room={room} ct={ct} spectator verified />
      <ChallengeTablePanel
        room={room}
        seat={null}
        spectator
        ct={ct}
        verified
        disciplineLabel="8-Ball"
        onLeave={() => setInLine(false)}
      />
    </div>
  );
}

export function HowToTurnSample() {
  const [phase, setPhase] = useState('called');
  const [calledUntil] = useState(() => Date.now() + 30000);
  const [rackUntil] = useState(() => Date.now() + 30000);

  if (phase === 'called') {
    return (
      <ChallengePrompts
        spectator={false}
        seat={null}
        room={{ matchFormat: PRACTICE_FORMAT, seats: [{ seat: 1, userId: 'alex', displayName: 'Alex' }] }}
        ct={{
          called: { deadline: calledUntil },
          accept: () => setPhase('holder'),
          leaveLine: () => setPhase('passed'),
          pending: false
        }}
      />
    );
  }

  if (phase === 'holder') {
    return (
      <ChallengePrompts
        spectator={false}
        seat={1}
        room={practiceRoom({
          queue: [],
          youHold: true,
          pendingStart: { deadline: rackUntil, holderSeat: 1 }
        })}
        ct={{
          called: null,
          startMatch: () => setPhase('racked'),
          leaveSeat: () => setPhase('passed'),
          pending: false
        }}
      />
    );
  }

  return (
    <div className={styles.lobby}>
      <p className={styles.caption}>
        {phase === 'racked'
          ? 'The balls are racked. The table holder breaks.'
          : 'You passed. The next player in line is called.'}
      </p>
    </div>
  );
}

export function HowToWatchSample() {
  const [tab, setTab] = useState('table');

  return (
    <div className={styles.stack}>
      <p className={styles.caption}>Watch a live table, then chat. Table chat is only that table.</p>
      <div className={chat.tabs} role="tablist" aria-label="Chat">
        <button
          type="button"
          className={`${chat.tab}${tab === 'table' ? ` ${chat.tabActive}` : ''}`}
          onClick={() => setTab('table')}
        >
          Table
        </button>
        <button
          type="button"
          className={`${chat.tab}${tab === 'lobby' ? ` ${chat.tabActive}` : ''}`}
          onClick={() => setTab('lobby')}
        >
          Lobby
        </button>
      </div>
      <ul className={chat.list}>
        {tab === 'table' ? (
          <li className={chat.msg}>
            <span className={chat.role_watcher}>watcher</span>
            <span className={chat.name}>Sam</span>
            <span>nice leave</span>
          </li>
        ) : (
          <li className={chat.msg}>
            <span className={chat.name}>Alex</span>
            <span>Who’s on the 8-ball table?</span>
          </li>
        )}
      </ul>
    </div>
  );
}
