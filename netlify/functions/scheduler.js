import { runSchedule } from '../../server/schedule.js';

export default async () => {
  const r = await runSchedule({ ...process.env, HOST: process.env.HOST || 'netlify' });
  console.log(JSON.stringify(r));
};
export const config = { schedule: '*/10 * * * *' };
