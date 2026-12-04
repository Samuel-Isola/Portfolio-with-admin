import h from '../../server/handlers/track.js';

export const onRequest = ({ request, env }) => h(request, env);
