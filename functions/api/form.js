import h from '../../server/handlers/form.js';

export const onRequest = ({ request, env }) => h(request, env);
