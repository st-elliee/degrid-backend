import test from 'ava';
import { queueSeconds } from '../config/constants.js';

/** The queue wait time defaults to 360 seconds and follows QUEUE_SECONDS from the environment. */
test.serial('queue wait time defaults to 360 seconds and follows QUEUE_SECONDS', function queueWaitTime(t) {
  const previous = process.env.QUEUE_SECONDS;
  try {
    delete process.env.QUEUE_SECONDS;
    t.is(queueSeconds(), 360);
    process.env.QUEUE_SECONDS = '10';
    t.is(queueSeconds(), 10);
    process.env.QUEUE_SECONDS = 'abc';
    t.is(queueSeconds(), 360);
  } finally {
    if (previous === undefined) delete process.env.QUEUE_SECONDS; else process.env.QUEUE_SECONDS = previous;
  }
});
