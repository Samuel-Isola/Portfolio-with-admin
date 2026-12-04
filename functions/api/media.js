import h from '../../server/handlers/media.js';

export const onRequest = ({ request, env }) => h(request, env);
