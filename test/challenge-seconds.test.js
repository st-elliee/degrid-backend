import test from 'ava';
import { Challenge, challengeSeconds } from '../models/Challenge.js';

/** The challenge time limit defaults to 40 seconds and follows CHALLENGE_SECONDS from the environment. */
test.serial('challenge time limit defaults to 40 seconds and follows CHALLENGE_SECONDS', function challengeTimeLimit(t) {
  const previous = process.env.CHALLENGE_SECONDS;
  try {
    delete process.env.CHALLENGE_SECONDS;
    t.is(challengeSeconds(), 40);
    process.env.CHALLENGE_SECONDS = '7';
    const challenge = Challenge(1, 1, 1, 1000);
    t.is(challenge.timeLimit, 7);
    t.is(challenge.expiresAt, 8000);
    process.env.CHALLENGE_SECONDS = 'abc';
    t.is(challengeSeconds(), 40);
  } finally {
    if (previous === undefined) delete process.env.CHALLENGE_SECONDS; else process.env.CHALLENGE_SECONDS = previous;
  }
});
