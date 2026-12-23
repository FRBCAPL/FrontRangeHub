import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaPlay } from 'react-icons/fa';
import styles from './GameModeSelector.module.css';
import {
  EIGHT_LEARN_TOPICS,
  HOW_TO_PLAY_TOPIC,
  LEARN_TOPICS,
  NINE_LEARN_TOPICS,
  ONE_POCKET_LEARN_TOPICS,
  STRAIGHT_POOL_LEARN_TOPICS
} from './learnTopics';
import LearnTopicModal from './LearnTopicModal';
import usePlayPoolAdminSettings from './admin/usePlayPoolAdminSettings';
import { GAME_EIGHT, GAME_NINE, GAME_ONE_POCKET, GAME_STRAIGHT, GAME_TEN } from './gameRules';
import { csiSectionHint } from './csiOfficialRules';
import {
  PLAY_POOL_BETA,
  PLAY_POOL_BETA_BLURB,
  PLAY_POOL_BETA_LABEL
} from './playPoolBeta';
import PlayPoolContactAdminModal from './PlayPoolContactAdminModal.jsx';
import PlayPoolAccountBar from './account/PlayPoolAccountBar.jsx';
import PlayModePickerModal from './PlayModePickerModal.jsx';
import { buildPickerGame } from './playModePickerOptions.js';
import { wakePlayPoolMpServer } from './online/mpConfig.js';
import usePlayPoolLiveGames from './online/usePlayPoolLiveGames.js';
import LiveGameWatchButton from './online/LiveGameWatchButton.jsx';
import { LobbyChatPanel, LobbyChatToggle } from './online/chat/LobbyChat.jsx';
import tenBallImg from '../../assets/tenball.svg';
import nineBallImg from '../../assets/ball9.svg';
import eightBallImg from '../../assets/8ball.svg';
import onePocketImg from '../../assets/ball1.svg';
import straightPoolImg from '../../assets/ball14.svg';

const CsiRulesViewer = lazy(() => import('./CsiRulesViewer'));

const GameModeSelector = ({
  onModeSelect,
  fromLogin = false,
  canAdmin = false,
  rendererLab = false,
  resumeByDiscipline = null,
  renderDisciplineResume = null,
  accountBarProps = null,
  /** (game) => void — open a spectator-enabled live game read-only. */
  onWatchLive = null
}) => {
  const liveGames = usePlayPoolLiveGames({ enabled: typeof onWatchLive === 'function' });
  const [openTopicId, setOpenTopicId] = useState(null);
  const [openCsiSection, setOpenCsiSection] = useState(null);
  const [contactAdminOpen, setContactAdminOpen] = useState(false);
  const [pickerDiscipline, setPickerDiscipline] = useState(null);
  const [lobbyChatOpen, setLobbyChatOpen] = useState(false);
  const adminSettings = usePlayPoolAdminSettings();
  const allTopics = [HOW_TO_PLAY_TOPIC, ...LEARN_TOPICS, ...NINE_LEARN_TOPICS, ...EIGHT_LEARN_TOPICS, ...ONE_POCKET_LEARN_TOPICS, ...STRAIGHT_POOL_LEARN_TOPICS];
  const openTopic = allTopics.find((topic) => topic.id === openTopicId) || null;

  const openLearnTopic = (topic) => {
    if (topic?.openOfficialCsi) {
      setOpenCsiSection(topic.openOfficialCsi);
      return;
    }
    setOpenTopicId(topic.id);
  };

  const renderLearnChip = (topic) => {
    if (topic?.openOfficialCsi) {
      return (
        <button
          type="button"
          title={csiSectionHint(topic.openOfficialCsi)}
          onClick={() => openLearnTopic(topic)}
        >
          {topic.label}
        </button>
      );
    }
    return (
      <button type="button" onClick={() => openLearnTopic(topic)}>
        {topic.label}
      </button>
    );
  };

  const splitLearnTopics = (topics) => ({
    csiTopic: topics.find((topic) => topic?.openOfficialCsi) || null,
    learnTopics: topics.filter((topic) => !topic?.openOfficialCsi)
  });

  const eightTopics = splitLearnTopics(EIGHT_LEARN_TOPICS);
  const nineTopics = splitLearnTopics(NINE_LEARN_TOPICS);
  const tenTopics = splitLearnTopics(LEARN_TOPICS);
  const onePocketTopics = splitLearnTopics(ONE_POCKET_LEARN_TOPICS);
  const straightTopics = splitLearnTopics(STRAIGHT_POOL_LEARN_TOPICS || []);

  const renderGameIntro = (title, ballSrc, ballAlt, csiTopic) => (
    <div className={styles.tutorialIntro}>
      <img src={ballSrc} alt={ballAlt} className={styles.gameBall} />
      <div className={styles.tutorialIntroText}>
        <h3>{title}</h3>
        {csiTopic && (
          <div className={styles.officialRulesChip}>
            {renderLearnChip(csiTopic)}
          </div>
        )}
      </div>
    </div>
  );
  const showEight = adminSettings.modes?.[GAME_EIGHT] !== false;
  const showNine = adminSettings.modes?.[GAME_NINE] !== false;
  const showTen = adminSettings.modes?.[GAME_TEN] !== false;
  const showOnePocket = adminSettings.modes?.[GAME_ONE_POCKET] !== false;
  const showStraight = (adminSettings.modes?.[GAME_STRAIGHT]
    ?? adminSettings.modes?.straightpool) !== false;

  const pickerGames = {
    [GAME_EIGHT]: buildPickerGame({
      discipline: GAME_EIGHT,
      title: '8-Ball',
      ballSrc: eightBallImg,
      accent: '#ef5350',
      tutorialId: 'eight-tutorial'
    }),
    [GAME_NINE]: buildPickerGame({
      discipline: GAME_NINE,
      title: '9-Ball',
      ballSrc: nineBallImg,
      accent: '#ffd54a',
      tutorialId: 'nine-tutorial'
    }),
    [GAME_TEN]: buildPickerGame({
      discipline: GAME_TEN,
      title: '10-Ball',
      ballSrc: tenBallImg,
      accent: '#42a5f5',
      tutorialId: 'tutorial'
    }),
    [GAME_ONE_POCKET]: buildPickerGame({
      discipline: GAME_ONE_POCKET,
      title: 'One Pocket',
      ballSrc: onePocketImg,
      accent: '#66bb6a',
      tutorialId: 'onepocket-tutorial'
    }),
    [GAME_STRAIGHT]: buildPickerGame({
      discipline: GAME_STRAIGHT,
      title: 'Straight Pool (14.1)',
      ballSrc: straightPoolImg,
      accent: '#ab47bc',
      tutorialId: 'straightpool-tutorial'
    })
  };

  const selectMode = (modeId) => {
    if (String(modeId).endsWith('-online-private')) {
      void wakePlayPoolMpServer();
    }
    setPickerDiscipline(null);
    onModeSelect(modeId);
  };

  const renderPlayButton = (discipline) => (
    <>
    {onWatchLive && (
      <LiveGameWatchButton games={liveGames[discipline]} onWatch={onWatchLive} />
    )}
    <div className={styles.launcherStack}>
      <button
        type="button"
        className={styles.playGameButton}
        onClick={() => setPickerDiscipline(discipline)}
      >
        <FaPlay aria-hidden="true" /> Play {pickerGames[discipline]?.title || 'Game'}
      </button>
    </div>
    </>
  );

  const renderCardResume = (discipline) => {
    if (typeof renderDisciplineResume !== 'function') {
      void resumeByDiscipline;
      return null;
    }
    const node = renderDisciplineResume(discipline);
    if (!node) return null;
    return <div className={styles.cardResumeSlot}>{node}</div>;
  };

  const chatToggle = (
    <LobbyChatToggle
      inline
      open={lobbyChatOpen}
      onToggle={() => setLobbyChatOpen((v) => !v)}
    />
  );

  return (
    <div className={styles.gameModeSelector}>
      <div className={styles.header}>
        {!fromLogin && (
          <button
            type="button"
            className={styles.backToDashboardButton}
            onClick={() => { window.location.href = '/dashboard'; }}
          >
            ← Back
          </button>
        )}
        {PLAY_POOL_BETA && (() => {
          const betaText = String(PLAY_POOL_BETA_BLURB)
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .join(' ');
          return (
            <div className={styles.betaBanner} role="status">
              <span className={styles.betaTag}>{PLAY_POOL_BETA_LABEL}</span>
              {betaText ? <p className={styles.betaBannerLead}>{betaText}</p> : null}
              <button
                type="button"
                className={styles.betaMessageBtn}
                onClick={() => setContactAdminOpen(true)}
              >
                Message admin
              </button>
            </div>
          );
        })()}
        <br /><h2>Play Pool - The Game!</h2>
        {rendererLab && (
          <p className={styles.welcomeNote}>
            Admin 3D lab. Start any game below. The table opens in 3D, and you can switch Classic, Enhanced, or 3D during the match.
          </p>
        )}
        <p className={styles.welcomeNote}>
          Welcome.<br />
          {' '}
          Play Pool uses CSI / BCA Pool League / USA Pool League rules.<br />
          {' '}
          Use each game’s Official CSI Rules button to open that game’s section of the rulebook.
        </p>
        <p className={styles.welcomeLinkRow}>
          <Link to="/usapl/info?topic=faq" className={styles.welcomeLink}>
            BCA vs BCAPL vs CSI — which rules? Read the FAQ →
          </Link>
        </p>
        {accountBarProps?.ready ? (
          <PlayPoolAccountBar
            {...accountBarProps}
            afterName={chatToggle}
          />
        ) : (
          <div className={styles.lobbyChatToggleRow}>{chatToggle}</div>
        )}
        {lobbyChatOpen && (
          <LobbyChatPanel />
        )}
        <div className={styles.headerActions}>
          {adminSettings.showHowToPlayButton !== false && (
            <button
              type="button"
              className={styles.howToPlayButton}
              onClick={() => setOpenTopicId(HOW_TO_PLAY_TOPIC.id)}
            >
              How to Play / Game Controls
            </button>
          )}
          {!PLAY_POOL_BETA && (
            <button
              type="button"
              className={styles.howToPlayButton}
              onClick={() => setContactAdminOpen(true)}
            >
              Message admin
            </button>
          )}
          {(canAdmin || import.meta.env.DEV) && (
            <Link to="/play-pool/stroke-lab" className={styles.adminLink}>
              Stroke Lab
            </Link>
          )}
          {canAdmin && (
            <Link to="/play-pool/admin" className={styles.adminLink}>
              Admin
            </Link>
          )}
          {canAdmin && (
            <Link to="/play-pool/renderers" className={styles.adminLink}>
              Play 3D
            </Link>
          )}
          {canAdmin && (
            <Link to="/play-pool/3d" className={styles.adminLink}>
              3D testing
            </Link>
          )}
          {canAdmin && (
            <Link to="/play-pool/3d/game" className={styles.adminLink}>
              3D experiment
            </Link>
          )}<br /><br /><br />
        </div>
      </div>

      <PlayPoolContactAdminModal
        isOpen={contactAdminOpen}
        onClose={() => setContactAdminOpen(false)}
      />

      <div className={styles.bundlesRow}>
        {showEight && (
          <div className={`${styles.tutorialBundle} ${styles.eightBundle}`}>
            {renderGameIntro('8-Ball', eightBallImg, '8-ball', eightTopics.csiTopic)}
            <div className={styles.whatYoullLearn}>
              <h3>What You'll Learn</h3>
              <ul>
                {eightTopics.learnTopics.map((topic) => (
                  <li key={topic.id}>
                    {renderLearnChip(topic)}
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.cardFooter}>
              {renderCardResume(GAME_EIGHT)}
              {renderPlayButton(GAME_EIGHT)}
            </div>
          </div>
        )}

        {showNine && (
          <div className={`${styles.tutorialBundle} ${styles.nineBundle}`}>
            {renderGameIntro('9-Ball', nineBallImg, '9-ball', nineTopics.csiTopic)}
            <div className={styles.whatYoullLearn}>
              <h3>What You'll Learn</h3>
              <ul>
                {nineTopics.learnTopics.map((topic) => (
                  <li key={topic.id}>
                    {renderLearnChip(topic)}
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.cardFooter}>
              {renderCardResume(GAME_NINE)}
              {renderPlayButton(GAME_NINE)}
            </div>
          </div>
        )}

        {showTen && (
          <div className={styles.tutorialBundle}>
            {renderGameIntro('10-Ball', tenBallImg, '10-ball', tenTopics.csiTopic)}
            <div className={styles.whatYoullLearn}>
              <h3>What You'll Learn</h3>
              <ul>
                {tenTopics.learnTopics.map((topic) => (
                  <li key={topic.id}>
                    {renderLearnChip(topic)}
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.cardFooter}>
              {renderCardResume(GAME_TEN)}
              {renderPlayButton(GAME_TEN)}
            </div>
          </div>
        )}
      </div>

      {(showOnePocket || showStraight) && (
        <div className={`${styles.bundlesRow} ${styles.bundlesRowSecondary}`}>
          {showOnePocket && (
            <div className={`${styles.tutorialBundle} ${styles.onePocketBundle}`}>
              {renderGameIntro('One Pocket', onePocketImg, 'One Pocket', onePocketTopics.csiTopic)}
              <div className={styles.whatYoullLearn}>
                <h3>What You'll Learn</h3>
                <ul>
                  {onePocketTopics.learnTopics.map((topic) => (
                    <li key={topic.id}>
                      {renderLearnChip(topic)}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.cardFooter}>
                {renderCardResume(GAME_ONE_POCKET)}
                {renderPlayButton(GAME_ONE_POCKET)}
              </div>
            </div>
          )}

          {showStraight && (
            <div className={`${styles.tutorialBundle} ${styles.straightBundle || ''}`}>
              {renderGameIntro('Straight Pool (14.1)', straightPoolImg, 'Straight Pool', straightTopics.csiTopic)}
              <div className={styles.whatYoullLearn}>
                <h3>What You'll Learn</h3>
                <ul>
                  {straightTopics.learnTopics.map((topic) => (
                    <li key={topic.id}>
                      {renderLearnChip(topic)}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.cardFooter}>
                {renderCardResume(GAME_STRAIGHT)}
                {renderPlayButton(GAME_STRAIGHT)}
              </div>
            </div>
          )}
        </div>
      )}

      <PlayModePickerModal
        game={pickerDiscipline ? pickerGames[pickerDiscipline] : null}
        onSelect={selectMode}
        onClose={() => setPickerDiscipline(null)}
      />
      <LearnTopicModal topic={openTopic} onClose={() => setOpenTopicId(null)} />
      {openCsiSection && (
        <Suspense fallback={null}>
          <CsiRulesViewer section={openCsiSection} onClose={() => setOpenCsiSection(null)} />
        </Suspense>
      )}
    </div>
  );
};

export default GameModeSelector;
