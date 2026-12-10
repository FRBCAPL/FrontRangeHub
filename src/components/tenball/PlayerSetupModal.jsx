import React, { useState } from 'react';
import useBackClose from '@shared/hooks/useBackClose.js';
import styles from './PlayerSetupModal.module.css';
import {
  BEST_OF_LENGTHS,
  BREAK_RULES,
  DEFAULT_MATCH,
  RACE_LENGTHS,
  customLength,
  gamesNeeded
} from './matchFormat';

const STRAIGHT_POOL_POINTS_PRESETS = [25, 50, 75, 100, 150];
const STRAIGHT_POOL_DEFAULT_POINTS = 25;

const capitalizeName = (value) => value.replace(/(^|\s)([a-z])/g, (_, space, letter) => space + letter.toUpperCase());

const PlayerSetupModal = ({
  initialNames,
  initialVsComputer,
  initialMatch,
  confirmLabel,
  title,
  /** discipline id — used to show Straight Pool points-to-win selector */
  discipline = null,
  /** When set (new match only), shows the Tutorial tips on/off choice. */
  initialLessonOn = null,
  onConfirm,
  onCancel,
  onCancelMatch
}) => {
  useBackClose(true, onCancel);
  const isStraightPool = discipline === 'straightpool';
  const starting = initialMatch || DEFAULT_MATCH;
  const [names, setNames] = useState(initialNames);
  const [vsComputer, setVsComputer] = useState(initialVsComputer);
  const showLessonChoice = initialLessonOn != null;
  const [lessonOn, setLessonOn] = useState(initialLessonOn !== false);
  const [matchType, setMatchType] = useState(isStraightPool ? 'single' : (starting.type || 'single'));
  const [breakRule, setBreakRule] = useState(starting.breakRule || DEFAULT_MATCH.breakRule);
  const [raceTo, setRaceTo] = useState(starting.type === 'race' && RACE_LENGTHS.includes(starting.length) ? starting.length : 5);
  const [bestOf, setBestOf] = useState(starting.type === 'bestof' && BEST_OF_LENGTHS.includes(starting.length) ? starting.length : 5);
  const [raceOther, setRaceOther] = useState(starting.type === 'race' && !RACE_LENGTHS.includes(starting.length));
  const [bestOther, setBestOther] = useState(starting.type === 'bestof' && !BEST_OF_LENGTHS.includes(starting.length));
  const [raceCustom, setRaceCustom] = useState(starting.type === 'race' && !RACE_LENGTHS.includes(starting.length) ? String(starting.length) : '');
  const [bestCustom, setBestCustom] = useState(starting.type === 'bestof' && !BEST_OF_LENGTHS.includes(starting.length) ? String(starting.length) : '');
  // Straight Pool: points-to-win
  const initialPts = starting.pointsToWin != null
    ? (STRAIGHT_POOL_POINTS_PRESETS.includes(Number(starting.pointsToWin)) ? Number(starting.pointsToWin) : null)
    : STRAIGHT_POOL_DEFAULT_POINTS;
  const [pointsPreset, setPointsPreset] = useState(initialPts ?? null);
  const [pointsCustom, setPointsCustom] = useState(
    starting.pointsToWin != null && !STRAIGHT_POOL_POINTS_PRESETS.includes(Number(starting.pointsToWin))
      ? String(starting.pointsToWin)
      : ''
  );
  const [pointsOther, setPointsOther] = useState(
    starting.pointsToWin != null && !STRAIGHT_POOL_POINTS_PRESETS.includes(Number(starting.pointsToWin))
  );

  const resolvedPointsToWin = isStraightPool
    ? (pointsOther ? (customLength(pointsCustom, { min: 1, max: 10000 }) || null) : (pointsPreset ?? STRAIGHT_POOL_DEFAULT_POINTS))
    : null;

  const raceLength = raceOther ? customLength(raceCustom, { min: 2, max: 99 }) : raceTo;
  const bestLength = bestOther ? customLength(bestCustom, { min: 3, max: 99, odd: true }) : bestOf;
  const customInvalid = isStraightPool
    ? (pointsOther && !resolvedPointsToWin)
    : ((matchType === 'race' && raceOther && !raceLength)
      || (matchType === 'bestof' && bestOther && !bestLength));

  const match = isStraightPool
    // Continuous points game — no multi-game "who breaks next" rule (CSI 6-1).
    ? { type: 'single', length: 1, breakRule: 'alternate', pointsToWin: resolvedPointsToWin ?? STRAIGHT_POOL_DEFAULT_POINTS }
    : {
      ...(matchType === 'race'
        ? { type: 'race', length: raceLength || 2 }
        : matchType === 'bestof'
          ? { type: 'bestof', length: bestLength || 3 }
          : { type: 'single', length: 1 }),
      breakRule
    };

  const breakHint = breakRule === 'winner'
    ? 'Winner of each game breaks the next.'
    : breakRule === 'loser'
      ? 'Loser of each game breaks the next.'
      : 'Players alternate the break each game.';

  const hint = isStraightPool
    ? (customInvalid
      ? 'Enter a valid points target (1–10000).'
      : `First to ${match.pointsToWin} points wins (one continuous game). Opening breaker is a coin flip. CSI opening break: called ball pocketed, or cue + two object balls to cushions after contact.`)
    : (matchType === 'single'
      ? `One game, then the match is over. Opening break is a coin flip. ${breakHint}`
      : customInvalid
        ? matchType === 'race'
          ? 'Enter a race from 2 to 99.'
          : 'Enter an odd number from 3 to 99.'
        : `First to ${gamesNeeded(match)} games. Opening break is a coin flip. ${breakHint}`);

  const submit = (event) => {
    event.preventDefault();
    if (customInvalid) return;
    onConfirm({
      names: {
        1: names[1],
        2: vsComputer ? '' : names[2]
      },
      vsComputer,
      match,
      ...(showLessonChoice ? { lessonOn } : {})
    });
  };

  return (
    <div className={styles.overlay} onClick={onCancel}>
      <form className={styles.card} onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>{title || 'New match'}</h2>
        <label className={styles.field}>
          Player 1
          <input
            type="text"
            maxLength={20}
            autoFocus
            placeholder="Player 1"
            value={names[1]}
            onChange={(event) => setNames((prev) => ({ ...prev, 1: capitalizeName(event.target.value) }))}
          />
        </label>
        <div className={styles.choice}>
          <button
            type="button"
            className={vsComputer ? styles.choiceOn : styles.choiceOff}
            onClick={() => setVsComputer(true)}
          >
            Computer
          </button>
          <button
            type="button"
            className={!vsComputer ? styles.choiceOn : styles.choiceOff}
            onClick={() => setVsComputer(false)}
          >
            Another player
          </button>
        </div>
        {!vsComputer && (
          <label className={styles.field}>
            Player 2
            <input
              type="text"
              maxLength={20}
              placeholder="Player 2"
              value={names[2]}
              onChange={(event) => setNames((prev) => ({ ...prev, 2: capitalizeName(event.target.value) }))}
            />
          </label>
        )}
        {isStraightPool && (
          <>
            <div className={styles.groupLabel}>Points to win</div>
            <div className={styles.lengths} aria-label="Points to win">
              {STRAIGHT_POOL_POINTS_PRESETS.map((pts) => (
                <button
                  key={pts}
                  type="button"
                  className={!pointsOther && pointsPreset === pts ? styles.lengthOn : styles.lengthOff}
                  onClick={() => { setPointsOther(false); setPointsPreset(pts); }}
                >
                  {pts}
                </button>
              ))}
              <button
                type="button"
                className={pointsOther ? styles.lengthOn : styles.lengthOff}
                onClick={() => setPointsOther(true)}
              >
                Other
              </button>
              {pointsOther && (
                <input
                  className={styles.otherLength}
                  type="number"
                  min="1"
                  max="10000"
                  inputMode="numeric"
                  placeholder="125"
                  aria-label="Points to win"
                  value={pointsCustom}
                  onChange={(event) => setPointsCustom(event.target.value)}
                />
              )}
            </div>
          </>
        )}
        {!isStraightPool && (
          <>
            <div className={styles.groupLabel}>Match</div>
            <div className={styles.choice}>
              <button
                type="button"
                className={matchType === 'single' ? styles.choiceOn : styles.choiceOff}
                onClick={() => setMatchType('single')}
              >
                Single game
              </button>
              <button
                type="button"
                className={matchType === 'race' ? styles.choiceOn : styles.choiceOff}
                onClick={() => setMatchType('race')}
              >
                Race
              </button>
              <button
                type="button"
                className={matchType === 'bestof' ? styles.choiceOn : styles.choiceOff}
                onClick={() => setMatchType('bestof')}
              >
                Best of
              </button>
            </div>
            {matchType === 'race' && (
              <div className={styles.lengths} aria-label="Race to">
                {RACE_LENGTHS.map((length) => (
                  <button
                    key={length}
                    type="button"
                    className={!raceOther && raceTo === length ? styles.lengthOn : styles.lengthOff}
                    onClick={() => {
                      setRaceOther(false);
                      setRaceTo(length);
                    }}
                  >
                    {length}
                  </button>
                ))}
                <button
                  type="button"
                  className={raceOther ? styles.lengthOn : styles.lengthOff}
                  onClick={() => setRaceOther(true)}
                >
                  Other
                </button>
                {raceOther && (
                  <input
                    className={styles.otherLength}
                    type="number"
                    min="2"
                    max="99"
                    inputMode="numeric"
                    placeholder="11"
                    aria-label="Race to"
                    value={raceCustom}
                    onChange={(event) => setRaceCustom(event.target.value)}
                  />
                )}
              </div>
            )}
            {matchType === 'bestof' && (
              <div className={styles.lengths} aria-label="Best of">
                {BEST_OF_LENGTHS.map((length) => (
                  <button
                    key={length}
                    type="button"
                    className={!bestOther && bestOf === length ? styles.lengthOn : styles.lengthOff}
                    onClick={() => {
                      setBestOther(false);
                      setBestOf(length);
                    }}
                  >
                    {length}
                  </button>
                ))}
                <button
                  type="button"
                  className={bestOther ? styles.lengthOn : styles.lengthOff}
                  onClick={() => setBestOther(true)}
                >
                  Other
                </button>
                {bestOther && (
                  <input
                    className={styles.otherLength}
                    type="number"
                    min="3"
                    max="99"
                    step="2"
                    inputMode="numeric"
                    placeholder="11"
                    aria-label="Best of"
                    value={bestCustom}
                    onChange={(event) => setBestCustom(event.target.value)}
                  />
                )}
              </div>
            )}
          </>
        )}
        {!isStraightPool && (
          <>
            <div className={styles.groupLabel}>Who breaks next</div>
            <div className={styles.choice}>
              {BREAK_RULES.map((rule) => (
                <button
                  key={rule.id}
                  type="button"
                  className={breakRule === rule.id ? styles.choiceOn : styles.choiceOff}
                  onClick={() => setBreakRule(rule.id)}
                >
                  {rule.label}
                </button>
              ))}
            </div>
          </>
        )}
        <p className={styles.hint}>{hint}</p>
        {showLessonChoice && (
          <>
            <div className={styles.groupLabel}>Tutorial tips</div>
            <div className={styles.choice}>
              <button
                type="button"
                className={lessonOn ? styles.choiceOn : styles.choiceOff}
                onClick={() => setLessonOn(true)}
              >
                On
              </button>
              <button
                type="button"
                className={!lessonOn ? styles.choiceOn : styles.choiceOff}
                onClick={() => setLessonOn(false)}
              >
                Off
              </button>
            </div>
            <p className={styles.hint}>
              {lessonOn
                ? 'The coach explains rules and offers tips as you play. You can turn tips off anytime during the game.'
                : 'No coaching tips — just play. You can turn tips back on during the game.'}
            </p>
          </>
        )}
        {confirmLabel === 'Save' && (
          <p className={styles.hint}>Games already won stay on the board.</p>
        )}
        <div className={styles.actions}>
          {onCancelMatch && (
            <button type="button" className={styles.cancelMatch} onClick={onCancelMatch}>
              Cancel match
            </button>
          )}
          <button type="button" className={styles.cancel} onClick={onCancel}>Cancel</button>
          <button type="submit" className={styles.confirm}>{confirmLabel}</button>
        </div>
      </form>
    </div>
  );
};

export default PlayerSetupModal;
