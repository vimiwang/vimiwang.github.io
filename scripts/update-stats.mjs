// Updates stats.json with today's follower counts. GitHub runs this once a day.
// Each account updates only if it is connected. If anything looks wrong, the last good number stays.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../stats.json', import.meta.url);
const stats = JSON.parse(readFileSync(file, 'utf8'));
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

async function getJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`the service answered ${response.status}`);
  return response.json();
}

const accounts = {
  youtube: process.env.YOUTUBE_API_KEY && (async () => {
    const data = await getJson(
      'https://www.googleapis.com/youtube/v3/channels?part=statistics&id=UCf4bDmf7d2Cmq4cg_QFA0cw',
      { headers: { 'X-Goog-Api-Key': process.env.YOUTUBE_API_KEY } });
    return Number(data.items?.[0]?.statistics?.subscriberCount);
  }),
  instagram: process.env.INSTAGRAM_FEED_URL && (async () => {
    const data = await getJson(process.env.INSTAGRAM_FEED_URL);
    return Number(data.followersCount);
  }),
};

for (const [name, read] of Object.entries(accounts)) {
  if (!read) { console.log(`${name}: not connected yet, keeping ${stats[name].followers}`); continue; }
  try {
    const followers = await read();
    // A missing number or a sudden 50% drop is almost certainly a mistake, not real news.
    if (!Number.isInteger(followers) || followers < stats[name].followers / 2) throw new Error('the number looks wrong');
    stats[name] = { followers, checked: today };
    console.log(`${name}: ${followers}`);
  } catch (error) {
    console.log(`::warning::${name} was not updated (${error.message}), keeping ${stats[name].followers}`);
  }
}

writeFileSync(file, JSON.stringify(stats, null, 2) + '\n');
