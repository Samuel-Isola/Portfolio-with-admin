import h from '../../server/handlers/team.js';

export default (request) => h(request, { ...process.env, HOST: process.env.HOST || 'netlify' });
export const config = { path: '/api/team' };
