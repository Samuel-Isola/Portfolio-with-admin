import h from '../../server/handlers/team.js';

export const onRequest = ({ request, env }) => h(request, env);
