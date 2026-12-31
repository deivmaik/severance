// Which account's chats this office may show. It is decided once, at the start.
//
// A Mac can hold a work account and a personal one. When you name one (FLOOR_ACCOUNT, FLOOR_PROFILE), the chats of
// any other account are never opened or shown, and nothing is shown when yours cannot be found.
import fs from 'node:fs';
import path from 'node:path';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isWhole = (a) => !!a && UUID.test(a.accountUuid) && UUID.test(a.organizationUuid);

const store = (home) => path.join(home, 'Library', 'Application Support', 'Claude', 'claude-code-sessions');
export const sessionsFolder = (home, account) => path.join(store(home), account.accountUuid, account.organizationUuid);

/**
 * Returns { account: { email, accountUuid, organizationUuid }, error: null } or { account: null, error: 'plain sentence' }.
 * email is null when only the folder of the chats is known. env can be replaced in tests.
 */
export function resolveAccount({ home, env = process.env }) {
  const wanted = env.FLOOR_ACCOUNT?.trim().toLowerCase() || null;
  const folder = env.FLOOR_PROFILE?.trim().replace(/^~(?=\/|$)/, home);
  const profile = folder ? path.resolve(home, folder) : null;

  const [, accountUuid, organizationUuid] = /^([^/]+)\/([^/]+?)\/?$/.exec(wanted ?? '') ?? [];
  const named = { email: null, accountUuid, organizationUuid };
  if (isWhole(named)) return { account: named, error: null };

  const file = path.join(profile ?? home, '.claude.json');
  const signedIn = signedInAt(file);
  if (wanted && signedIn?.email?.toLowerCase() !== wanted) return no(`FLOOR_ACCOUNT is ${wanted}, but that account is not signed in to Claude Code in ${file}. Nothing is shown. Sign in there with that address, or set FLOOR_ACCOUNT to its two folder names (see .env.example).`);
  if (wanted || profile) return signedIn ? { account: signedIn, error: null } : no(`Nobody is signed in to Claude Code in ${file}. Nothing is shown.`);

  // Nobody was named, so it is whoever uses the Claude app on this Mac.
  const found = accountsIn(store(home));
  const isSignedIn = (a) => a.accountUuid === signedIn?.accountUuid && a.organizationUuid === signedIn?.organizationUuid;
  if (signedIn && (!found.length || found.some(isSignedIn))) return { account: signedIn, error: null };
  if (found.length === 1) return { account: found[0], error: null };
  if (found.length) return no('This Mac has chats of more than one Claude account or organization. Say which one to show: set FLOOR_ACCOUNT in .env.local (see .env.example) and start the office again.');
  return no('There are no Claude chats on this Mac yet. Open the Code tab in the Claude app and start one. It shows up here by itself.');
}

const no = (error) => ({ account: null, error });

/** The account in a Claude Code profile, or null. */
function signedInAt(file) {
  let oauth = null;
  try { oauth = JSON.parse(fs.readFileSync(file, 'utf8')).oauthAccount; } catch { /* nobody */ }
  const account = oauth && { email: typeof oauth.emailAddress === 'string' ? oauth.emailAddress : null, accountUuid: oauth.accountUuid, organizationUuid: oauth.organizationUuid };
  return isWhole(account) ? account : null;
}

/** Every account with chats: one folder each, and in it one per organization. Only the names are read. */
function accountsIn(folder) {
  const names = (dir) => { try { return fs.readdirSync(dir).filter((n) => UUID.test(n)); } catch { return []; } };
  return names(folder).flatMap((accountUuid) => names(path.join(folder, accountUuid)).map((organizationUuid) => ({ email: null, accountUuid, organizationUuid })));
}
