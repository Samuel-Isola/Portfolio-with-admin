import h from '../../server/handlers/publish.js';

export const onRequest = ({ request, env }) => h(request, env);
