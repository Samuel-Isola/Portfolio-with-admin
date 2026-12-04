import { runSchedule } from '../server/schedule.js';

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runSchedule(env).then((r) => console.log(JSON.stringify(r))));
  },
  fetch: () => new Response('Scheduler is running.', { status: 200 }),
};
