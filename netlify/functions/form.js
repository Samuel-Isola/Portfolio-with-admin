import h from '../../server/handlers/form.js';

export default (request) => h(request, { ...process.env, HOST: process.env.HOST || 'netlify' });
export const config = { path: '/api/form' };
