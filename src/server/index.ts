import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';

import { boardRoutes } from './routes/board.js';
import { verifyRoutes } from './routes/verify.js';
import { hintRoutes } from './routes/hint.js';
import { chainRoutes } from './routes/chain.js';
import { leaderboardRoutes } from './routes/leaderboard.js';
import { archiveRoutes } from './routes/archive.js';
import { startRoutes } from './routes/start.js';
import { engagementRoutes } from './routes/engagement.js';
import { yesterdayRoutes } from './routes/yesterday.js';
import { internalRoutes } from './internal/index.js';

const app = new Hono();

app.route('/api', boardRoutes);
app.route('/api', verifyRoutes);
app.route('/api', hintRoutes);
app.route('/api', chainRoutes);
app.route('/api', leaderboardRoutes);
app.route('/api', archiveRoutes);
app.route('/api', startRoutes);
app.route('/api', engagementRoutes);
app.route('/api', yesterdayRoutes);
app.route('/internal', internalRoutes);

app.onError((err, c) => {
  console.error(`unhandled error: ${err.stack ?? err}`);
  return c.json({ error: 'internal' }, 500);
});

const port = getServerPort();
const server = serve({ fetch: app.fetch, createServer, port });
server.on('error', (err) => console.error(`server error; ${err.stack}`));
