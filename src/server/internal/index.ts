import { Hono } from 'hono';

import { prebuildBoards } from './prebuild.js';
import { publishDailyBoard } from './publish-daily.js';
import { publishNow } from './publish-now.js';
import { onAppInstall } from './on-install.js';

/**
 * Platform-invoked routes under /internal/. Validation requires every
 * devvit.json-declared endpoint to live here and start with /internal/.
 */
export const internalRoutes = new Hono();

internalRoutes.post('/scheduler/publish-daily-board', publishDailyBoard);
internalRoutes.post('/scheduler/prebuild-boards', prebuildBoards);
internalRoutes.post('/menu/publish-now', publishNow);
internalRoutes.post('/triggers/on-app-install', onAppInstall);
