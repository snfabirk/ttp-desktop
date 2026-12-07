// Supabase Edge Function "riot-link" (v6.22.0): proves on the SERVER that a
// Riot account belongs to the signed-in user before it is linked.
//
// The app can no longer insert into riot_accounts itself (supabase/011). Flow:
//   { action: "start", gameName, tagLine, platform, region }
//     -> picks a starter icon (0-28) that differs from the current one
//   { action: "check", puuid }
//     -> asks Riot for the current icon; if it matches, the account is linked
//
// Secrets (Dashboard -> Edge Functions -> Secrets): RIOT_API_KEY = the
// THREE-TRICK-PONY product key. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are
// provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

const RIOT_KEY = Deno.env.get('RIOT_API_KEY') ?? '';
// legacy service_role key, or the new-style secret key (projects without legacy keys)
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { const all = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return all.default ?? Object.values(all)[0] ?? ''; } catch { return ''; }
}
const SERVICE_KEY = serviceKey();
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY || 'missing', {
  auth: { persistSession: false, autoRefreshToken: false }
});

const PLATFORMS = new Set(['br1', 'eun1', 'euw1', 'jp1', 'kr', 'la1', 'la2', 'me1', 'na1', 'oc1', 'ru', 'sg2', 'tr1', 'tw2', 'vn2']);
const REGIONS = new Set(['americas', 'asia', 'europe']);
const MAX_ACCOUNTS = 5;
const STARTER_ICONS = Array.from({ length: 29 }, (_, i) => i); // every account owns icons 0-28
const VERIFY_MINUTES = 30;
const STARTS_PER_HOUR = 15;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function riot(url: string) {
  const r = await fetch(url, { headers: { 'X-Riot-Token': RIOT_KEY } });
  if (r.status === 404) return null;
  if (r.status === 429) throw new HttpError(429, "Riot's servers are busy - try again in a minute.");
  if (!r.ok) throw new HttpError(502, `Riot API error (${r.status}) - try again later.`);
  return r.json();
}
async function currentIcon(platform: string, puuid: string): Promise<number> {
  const s = await riot(`https://${platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`);
  if (!s) throw new HttpError(400, `This Riot account has no League profile on ${platform.toUpperCase()}.`);
  return Number(s.profileIconId);
}
async function accountCount(userId: string) {
  const { count, error } = await admin.from('riot_accounts').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) throw error;
  return count ?? 0;
}

async function start(userId: string, body: Record<string, unknown>) {
  const gameName = String(body.gameName ?? '').trim();
  const tagLine = String(body.tagLine ?? '').trim().replace(/^#/, '');
  const platform = String(body.platform ?? 'euw1').toLowerCase();
  const region = String(body.region ?? 'europe').toLowerCase();
  if (!gameName || gameName.length > 32 || !tagLine || tagLine.length > 10) throw new HttpError(400, 'Please use the format Name#Tag.');
  if (!PLATFORMS.has(platform) || !REGIONS.has(region)) throw new HttpError(400, 'Unknown server region.');

  const { count: recent } = await admin.from('riot_verifications').select('puuid', { count: 'exact', head: true })
    .eq('user_id', userId).gt('created_at', new Date(Date.now() - 3600_000).toISOString());
  if ((recent ?? 0) >= STARTS_PER_HOUR) throw new HttpError(429, 'Too many link attempts - try again in an hour.');

  const acc = await riot(`https://${region}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`);
  if (!acc || !acc.puuid) throw new HttpError(400, 'No Riot account with this name was found.');

  const { data: taken } = await admin.from('riot_accounts').select('user_id').eq('puuid', acc.puuid).maybeSingle();
  if (taken) throw new HttpError(400, taken.user_id === userId ? 'This summoner is already linked to your profile.' : 'This summoner is already linked to another profile.');
  if (await accountCount(userId) >= MAX_ACCOUNTS) throw new HttpError(400, `You can link up to ${MAX_ACCOUNTS} summoners - unlink one first.`);

  const icon = await currentIcon(platform, acc.puuid);
  const options = STARTER_ICONS.filter(i => i !== icon);
  const target = options[crypto.getRandomValues(new Uint32Array(1))[0] % options.length];
  const { error } = await admin.from('riot_verifications').upsert({
    user_id: userId, puuid: acc.puuid, game_name: acc.gameName, tag_line: acc.tagLine, platform,
    target_icon: target, created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + VERIFY_MINUTES * 60_000).toISOString()
  });
  if (error) throw error;
  return { verified: false, puuid: acc.puuid, gameName: acc.gameName, tagLine: acc.tagLine, currentIcon: icon, targetIcon: target };
}

async function check(userId: string, body: Record<string, unknown>) {
  const puuid = String(body.puuid ?? '');
  const { data: v, error } = await admin.from('riot_verifications').select('*').eq('user_id', userId).eq('puuid', puuid).maybeSingle();
  if (error) throw error;
  if (!v || new Date(v.expires_at).getTime() < Date.now()) throw new HttpError(400, 'This check expired - please start again.');

  const icon = await currentIcon(v.platform, puuid);
  if (icon !== v.target_icon) return { verified: false, currentIcon: icon, targetIcon: v.target_icon };

  const count = await accountCount(userId);
  if (count >= MAX_ACCOUNTS) throw new HttpError(400, `You can link up to ${MAX_ACCOUNTS} summoners - unlink one first.`);
  const { error: e2 } = await admin.from('riot_accounts').insert({
    user_id: userId, puuid, game_name: v.game_name, tag_line: v.tag_line, is_active: count === 0
  });
  if (e2) {
    if (e2.code === '23505') throw new HttpError(400, 'This summoner is already linked to another profile.');
    throw e2;
  }
  await admin.from('riot_verifications').delete().eq('user_id', userId).eq('puuid', puuid);
  return { verified: true };
}

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    if (!RIOT_KEY) throw new HttpError(500, 'Server is missing its Riot API key (secret RIOT_API_KEY).');
    if (!SERVICE_KEY) throw new HttpError(500, 'Server is missing its service key.');
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) throw new HttpError(401, 'Not signed in.');
    const body = await req.json().catch(() => ({}));
    if (body.action === 'start') return json(await start(user.id, body));
    if (body.action === 'check') return json(await check(user.id, body));
    throw new HttpError(400, 'Unknown action.');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    return json({ error: e instanceof HttpError ? e.message : 'Something went wrong on the server.' }, status);
  }
});
