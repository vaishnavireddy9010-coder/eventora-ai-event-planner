// Netlify Server entry: runs the Eventora Express API (server/index.ts),
// which listens on process.env.PORT as Netlify expects.
import type { Config } from '@netlify/server';
import '../../server/index.ts';

export const config: Config = {
  path: '/api/*',
};
