import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaGraduationCap, FaPlay, FaGlobe } from 'react-icons/fa';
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
  resumeByDiscipline = null,
  renderDisciplineResume = null,
  accountBarProps = null
}) => {
  const [openTopicId, setOpenTopicId] = useState(null);
  const [openCsiSection, setOpenCsiSection] = useState(null);
  const [contactAdminOpen, setContactAdminOpen] = useState(false);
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

  const tenTutorial = {
    id: 'tutorial',
    title: 'Interactive Tutorial',
    description: 'Learn the rules while you play against the computer or a friend.',
    icon: FaGraduationCap,
    color: '#42a5f5'
  };
  const tenPlay = {
    id: 'play',
    title: 'Play 10-Ball',
    description: 'Match vs computer or a friend.',
    icon: FaPlay,
    color: '#1e88e5'
  };
  const nineTutorial = {
    id: 'nine-tutorial',
    title: '9-Ball Tutorial',
    description: 'Learn the rules while you play against the computer or a friend.',
    icon: FaGraduationCap,
    color: '#ffd54a'
  };
  const ninePlay = {
    id: 'nine-play',
    title: 'Play 9-Ball',
    description: 'Play vs computer or a friend - tutorial & tips turned off.',
    icon: FaPlay,
    color: '#f9a825'
  };
  const eightTutorial = {
    id: 'eight-tutorial',
    title: '8-Ball Tutorial',
    description: 'Learn the rules while you play against the computer or a friend.',
    icon: FaGraduationCap,
    color: '#ef5350'
  };
  const eightPlay = {
    id: 'eight-play',
    title: 'Play 8-Ball',
    description: 'Play vs computer or a friend - tutorial & tips turned off.',
    icon: FaPlay,
    color: '#c62828'
  };
  const onePocketTutorial = {
    id: 'onepocket-tutorial',
    title: 'One Pocket Tutorial',
    description: 'Learn the rules while you play against the computer or a friend.',
    icon: FaGraduationCap,
    color: '#66bb6a'
  };
  const onePocketPlay = {
    id: 'onepocket-play',
    title: 'Play One Pocket',
    description: 'Match vs computer or a friend.',
    icon: FaPlay,
    color: '#2e7d32'
  };
  const straightTutorial = {
    id: 'straightpool-tutorial',
    title: 'Straight Pool Tutorial',
    description: 'Learn the rules while you play against the computer or a friend.',
    icon: FaGraduationCap,
    color: '#8e44ad'
  };
  const straightPlay = {
    id: 'straightpool-play',
    title: 'Play Straight Pool (14.1)',
    description: 'Race to points vs computer or a friend.',
    icon: FaPlay,
    color: '#6c3483'
  };
  const onlinePrivateFor = (disciplineId, title) => ({
    id: `${disciplineId}-online-private`,
    title: `Online ${title}`,
    description: 'Private room code match.',
    icon: FaGlobe,
    color: '#00897b'
  });

  const renderLauncher = (mode, className) => {
    const IconComponent = mode.icon;
    return (
      <div
        className={className}
        onClick={() => onModeSelect(mode.id)}
      >
        <div className={styles.modeIcon} style={{ backgroundColor: mode.color }}>
          <IconComponent />
        </div>
        <div className={styles.modeContent}>
          <h3>{mode.title}</h3>
          <p>{mode.description}</p>
        </div>
        <div className={styles.modeArrow}>→</div>
      </div>
    );
  };

  const renderCardResume = (discipline) => {
    if (typeof renderDisciplineResume !== 'function') {
      void resumeByDiscipline;
      return null;
    }
    const node = renderDisciplineResume(discipline);
    if (!node) return null;
    return <div className={styles.cardResumeSlot}>{node}</div>;
  };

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
        <h2>Play Pool</h2>
        {accountBarProps ? <PlayPoolAccountBar {...accountBarProps} /> : null}
        {PLAY_POOL_BETA && (() => {
          const [betaLead, ...betaRest] = String(PLAY_POOL_BETA_BLURB).split('\n');
          return (
            <div className={styles.betaBanner} role="status">
              <div className={styles.betaBannerMain}>
                <span className={styles.betaTag}>{PLAY_POOL_BETA_LABEL}</span>
                {betaLead ? <p className={styles.betaBannerLead}>{betaLead}</p> : null}
              </div>
              {betaRest.map((line) => (
                <p key={line} className={styles.betaBannerSub}>{line}</p>
              ))}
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
        <p className={styles.welcomeNote}>
          Welcome.<br />
          {' '}
          Play Pool uses CSI / BCA Pool League / USA Pool League rules.<br />
          {' '}
          Use each game’s Official CSI Rules button to open that game’s section of the rulebook.
        </p>
        <div className={styles.headerActions}>
          {adminSettings.showHowToPlayButton !== false && (
            <button
              type="button"
              className={styles.howToPlayButton}
              onClick={() => setOpenTopicId(HOW_TO_PLAY_TOPIC.id)}
            >
              How to Play / Controls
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
          {canAdmin && (
            <Link to="/play-pool/admin" className={styles.adminLink}>
              Admin
            </Link>
          )}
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
              <div className={styles.launcherStack}>
                {renderLauncher(eightTutorial, `${styles.modeCard} ${styles.eightCard}`)}
                {renderLauncher(eightPlay, `${styles.modeCard} ${styles.eightPlayCard}`)}
                {renderLauncher(onlinePrivateFor(GAME_EIGHT, '8-Ball'), `${styles.modeCard} ${styles.onlineCard}`)}
              </div>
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
              <div className={styles.launcherStack}>
                {renderLauncher(nineTutorial, `${styles.modeCard} ${styles.nineCard}`)}
                {renderLauncher(ninePlay, `${styles.modeCard} ${styles.ninePlayCard}`)}
                {renderLauncher(onlinePrivateFor(GAME_NINE, '9-Ball'), `${styles.modeCard} ${styles.onlineCard}`)}
              </div>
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
              <div className={styles.launcherStack}>
                {renderLauncher(tenTutorial, styles.modeCard)}
                {renderLauncher(tenPlay, `${styles.modeCard} ${styles.playCard}`)}
                {renderLauncher(onlinePrivateFor(GAME_TEN, '10-Ball'), `${styles.modeCard} ${styles.onlineCard}`)}
              </div>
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
                <div className={styles.launcherStack}>
                  {renderLauncher(onePocketTutorial, `${styles.modeCard} ${styles.onePocketCard}`)}
                  {renderLauncher(onePocketPlay, `${styles.modeCard} ${styles.onePocketPlayCard}`)}
                  {renderLauncher(onlinePrivateFor(GAME_ONE_POCKET, 'One Pocket'), `${styles.modeCard} ${styles.onlineCard}`)}
                </div>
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
                <div className={styles.launcherStack}>
                  {renderLauncher(straightTutorial, `${styles.modeCard} ${styles.straightCard || ''}`)}
                  {renderLauncher(straightPlay, `${styles.modeCard} ${styles.straightPlayCard || ''}`)}
                  {renderLauncher(onlinePrivateFor(GAME_STRAIGHT, 'Straight Pool'), `${styles.modeCard} ${styles.onlineCard}`)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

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
