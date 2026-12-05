import React, { useEffect, useMemo, useState } from 'react';
import {
  BEST_OF_LENGTHS,
  BREAK_RULES,
  DEFAULT_MATCH,
  RACE_LENGTHS,
  customLength,
  gamesNeeded
} from '../matchFormat';
import styles from './OnlineMatchFormatFields.module.css';

const STRAIGHT_POOL_POINTS_PRESETS = [25, 50, 75, 100, 150];
const STRAIGHT_POOL_DEFAULT_POINTS = 25;

/**
 * Match format controls for the online lobby (race / best-of / single / SP points).
 * Mirrors local PlayerSetupModal options without names or opponent mode.
 */
export default function OnlineMatchFormatFields({
  discipline,
  initialMatch = DEFAULT_MATCH,
  onChange
}) {
  const isStraightPool = discipline === 'straightpool';
  const starting = initialMatch || DEFAULT_MATCH;

  const [matchType, setMatchType] = useState(isStraightPool ? 'single' : (starting.type || 'single'));
  const [breakRule, setBreakRule] = useState(starting.breakRule || DEFAULT_MATCH.breakRule);
  const [raceTo, setRaceTo] = useState(
    starting.type === 'race' && RACE_LENGTHS.includes(starting.length) ? starting.length : 5
  );
  const [bestOf, setBestOf] = useState(
    starting.type === 'bestof' && BEST_OF_LENGTHS.includes(starting.length) ? starting.length : 5
  );
  const [raceOther, setRaceOther] = useState(
    starting.type === 'race' && !RACE_LENGTHS.includes(starting.length)
  );
  const [bestOther, setBestOther] = useState(
    starting.type === 'bestof' && !BEST_OF_LENGTHS.includes(starting.length)
  );
  const [raceCustom, setRaceCustom] = useState(
    starting.type === 'race' && !RACE_LENGTHS.includes(starting.length) ? String(starting.length) : ''
  );
  const [bestCustom, setBestCustom] = useState(
    starting.type === 'bestof' && !BEST_OF_LENGTHS.includes(starting.length) ? String(starting.length) : ''
  );

  const initialPts = starting.pointsToWin != null
    ? (STRAIGHT_POOL_POINTS_PRESETS.includes(Number(starting.pointsToWin))
      ? Number(starting.pointsToWin)
      : null)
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

  // Reset race/best-of when switching into Straight Pool (continuous points game).
  useEffect(() => {
    if (isStraightPool) {
      setMatchType('single');
    }
  }, [isStraightPool]);

  const resolvedPointsToWin = isStraightPool
    ? (pointsOther
      ? (customLength(pointsCustom, { min: 1, max: 10000 }) || null)
      : (pointsPreset ?? STRAIGHT_POOL_DEFAULT_POINTS))
    : null;

  const raceLength = raceOther ? customLength(raceCustom, { min: 2, max: 99 }) : raceTo;
  const bestLength = bestOther ? customLength(bestCustom, { min: 3, max: 99, odd: true }) : bestOf;
  const customInvalid = isStraightPool
    ? (pointsOther && !resolvedPointsToWin)
    : ((matchType === 'race' && raceOther && !raceLength)
      || (matchType === 'bestof' && bestOther && !bestLength));

  const match = useMemo(() => {
    if (isStraightPool) {
      return {
        type: 'single',
        length: 1,
        breakRule: 'alternate',
        pointsToWin: resolvedPointsToWin ?? STRAIGHT_POOL_DEFAULT_POINTS
      };
    }
    return {
      ...(matchType === 'race'
        ? { type: 'race', length: raceLength || 2 }
        : matchType === 'bestof'
          ? { type: 'bestof', length: bestLength || 3 }
          : { type: 'single', length: 1 }),
      breakRule
    };
  }, [
    isStraightPool,
    matchType,
    breakRule,
    raceLength,
    bestLength,
    resolvedPointsToWin
  ]);

  useEffect(() => {
    onChange?.({ match, invalid: customInvalid });
  }, [match, customInvalid, onChange]);

  const breakHint = breakRule === 'winner'
    ? 'Winner of each game breaks the next.'
    : breakRule === 'loser'
      ? 'Loser of each game breaks the next.'
      : 'Players alternate the break each game.';

  const hint = isStraightPool
    ? (customInvalid
      ? 'Enter a valid points target (1–10000).'
      : `First to ${match.pointsToWin} points wins (one continuous game).`)
    : (matchType === 'single'
      ? `One game, then the match is over. ${breakHint}`
      : customInvalid
        ? matchType === 'race'
          ? 'Enter a race from 2 to 99.'
          : 'Enter an odd number from 3 to 99.'
        : `First to ${gamesNeeded(match)} games. ${breakHint}`);

  return (
    <div className={styles.root}>
      {isStraightPool ? (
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
      ) : (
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
    </div>
  );
}
