// Le calendrier public et les commits des dépôts suivis ont des périmètres différents.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const LOGIN = 'Kaysuto';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!token) throw new Error('Définir GITHUB_TOKEN ou GH_TOKEN');

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'kaysuto-profile' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data;
}

const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const annee = Number(today.slice(0, 4));
const { user } = await gql(`query($login: String!) { user(login: $login) {
  createdAt
  contributionsCollection {
    contributionCalendar { weeks { contributionDays { contributionCount } } }
  }
} }`, { login: LOGIN });

// Une année sans contribution doit aussi interrompre une série.
const days = [];
let commitsThisYear;
for (let year = Number(user.createdAt.slice(0, 4)); year <= annee; year++) {
  const { user: u } = await gql(`query($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  } }`, { login: LOGIN, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` });
  if (year === annee) commitsThisYear = u.contributionsCollection.totalCommitContributions;
  for (const w of u.contributionsCollection.contributionCalendar.weeks) days.push(...w.contributionDays);
}
const past = days.filter(d => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));

// Longest run of active days; the current run may still end yesterday (today is not over yet).
let longest = 0, run = 0;
for (const d of past) { run = d.contributionCount ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0, i = past.length - 1;
if (i >= 0 && !past[i].contributionCount) i--;
for (; i >= 0 && past[i].contributionCount; i--) current++;

const data = {
  updated: today,
  total: past.reduce((n, d) => n + d.contributionCount, 0),
  since: user.createdAt.slice(0, 4),
  current,
  longest,
  commitsThisYear,
  // The profile calendar for the heatmap: the last year, Sunday-first weeks, oldest first.
  weeks: user.contributionsCollection.contributionCalendar.weeks.map(w => w.contributionDays.map(d => d.contributionCount)),
};
// Commits authored per project, for the "Mes commits" card. Most repositories are private, so this needs a
// personal token in COMMITS_TOKEN; a repository the token cannot read keeps its last known count.
const PROJECTS = {
  'Jelly': ['Kaysuto/playjelly'],
  'Mirum Orbis': ['Kaysuto/mirum-orbis'],
  'Clover Games': ['theclovergames/clovergames', 'theclovergames/clover-launcher', 'theclovergames/clover-bot', 'theclovergames/wiki', 'theclovergames/guide', 'theclovergames/.github'],
  'Madow': ['Kaysuto/madow'],
  'Guides & outils': [
    'Kaysuto/Kaysuto', 'Kaysuto/no-hello', 'Kaysuto/pelican-installation-fr', 'Kaysuto/pterodactyl-installation-fr',
    'Kaysuto/rdp-windows11', 'Kaysuto/rename-mkv-track', 'Kaysuto/snake-profile', 'Kaysuto/spotify-discord-status',
    'Kaysuto/readme-roast', 'Kaysuto/repo-weather',
  ],
  'Portfolio': ['Kaysuto/portfolio'],
};
const previous = (() => { try { return JSON.parse(readFileSync(new URL('./data/github.json', import.meta.url), 'utf8')).repoCommits ?? {}; } catch { return {}; } })();
const repoToken = process.env.COMMITS_TOKEN || token;
async function countCommits(repo) {
  const res = await fetch(`https://api.github.com/repos/${repo}/commits?author=${LOGIN}&per_page=1`, {
    headers: { authorization: `bearer ${repoToken}`, accept: 'application/vnd.github+json', 'user-agent': 'kaysuto-profile' },
  });
  if (!res.ok) {
    if (res.status !== 404 || previous[repo] == null) throw new Error(`Lecture de ${repo} impossible (HTTP ${res.status})`);
    console.warn(`Accès indisponible pour ${repo}, dernier décompte conservé.`);
    data.partiel = true;
    return previous[repo];
  }
  const last = res.headers.get('link')?.match(/[?&]page=(\d+)>; rel="last"/);
  return last ? Number(last[1]) : (await res.json()).length;
}
const repoCommits = {};
for (const repo of Object.values(PROJECTS).flat()) repoCommits[repo] = await countCommits(repo);
data.repoCommits = repoCommits;
data.commits = Object.fromEntries(Object.entries(PROJECTS).map(([name, repos]) => [name, repos.reduce((n, r) => n + repoCommits[r], 0)]));

mkdirSync(new URL('./data/', import.meta.url), { recursive: true });
writeFileSync(new URL('./data/github.json', import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
console.log(`total ${data.total} · current ${data.current} · longest ${data.longest} · updated ${data.updated}`);
