import React from 'react';
import HowToAimDemo from './HowToAimDemo.jsx';
import HowToCueDemo from './HowToCueDemo.jsx';
import {
  HowToButtonsSample,
  HowToCallSample,
  HowToChallengeSample,
  HowToOnlineSample,
  HowToStatusSample,
  HowToTurnSample,
  HowToWatchSample
} from './HowToGameSamples.jsx';

const SAMPLES = {
  call: HowToCallSample,
  status: HowToStatusSample,
  buttons: HowToButtonsSample,
  online: HowToOnlineSample,
  challenge: HowToChallengeSample,
  turn: HowToTurnSample,
  watch: HowToWatchSample
};

export default function HowToDemo({ kind }) {
  if (kind === 'cue' || kind === 'power') return <HowToCueDemo emphasis={kind} />;
  if (kind === 'aim' || kind === 'lock') return <HowToAimDemo mode={kind} />;
  const Sample = SAMPLES[kind];
  if (!Sample) return null;
  return <Sample />;
}
