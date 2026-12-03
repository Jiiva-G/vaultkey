/**
 * Builds the Windows app and publishes it as a GitHub Release, safely:
 *   1. creates (or reuses) a DRAFT release for v<version>, so electron-builder never races
 *      to create it and users never see a half-uploaded release;
 *   2. builds and uploads with electron-builder;
 *   3. checks every required file is there, then publishes the draft.
 * A published release that is missing latest.yml (an earlier failed upload) is turned back into
 * a draft and repaired. A complete published release for this version stops the script:
 * bump "version" in package.json first.
 *
 * Usage (PowerShell):  $env:GH_TOKEN = "<token>";  npm run release:win
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const { owner, repo } = pkg.build.publish[0];
const version = pkg.version;
const tag = `v${version}`;
const token = process.env.GH_TOKEN;
const API = `https://api.github.com/repos/${owner}/${repo}`;

const REQUIRED_ASSETS = [
    'latest.yml',
    `${pkg.build.productName}-Setup-${version}.exe`,
    `${pkg.build.productName}-Setup-${version}.exe.blockmap`,
    `${pkg.build.productName}-${version}-Portable.exe`,
];

function fail(message) {
    console.error(`\n✖ ${message}\n`);
    process.exit(1);
}

function run(command) {
    console.log(`\n> ${command}`);
    const result = spawnSync(command, { stdio: 'inherit', shell: true });
    if (result.status !== 0) fail(`Command failed: ${command}`);
}

function git(args) {
    const r = spawnSync('git', args, { encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : '';
}

async function gh(method, path, body) {
    const res = await fetch(`${API}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
        const text = await res.text();
        if (res.status === 401) fail('GitHub rejected GH_TOKEN (401). Check the token value.');
        if (res.status === 403) fail('GH_TOKEN lacks permission (403). It needs "Contents: Read and write" on this repo.');
        fail(`GitHub API ${method} ${path} failed: ${res.status} ${text}`);
    }
    return res.status === 204 ? null : res.json();
}

async function findRelease() {
    // The list endpoint includes drafts (the by-tag endpoint does not).
    const releases = await gh('GET', '/releases?per_page=100');
    return releases.find(r => r.tag_name === tag) || null;
}

// ---- Pre-flight ----
if (!token) fail('GH_TOKEN is not set. In PowerShell run:  $env:GH_TOKEN = "<your token>"');
if (git(['status', '--porcelain'])) fail('You have uncommitted changes. Commit and push them first, so the release matches the code on GitHub.');
const head = git(['rev-parse', 'HEAD']);
const remoteMain = git(['ls-remote', 'origin', 'refs/heads/main']).split(/\s+/)[0];
if (head !== remoteMain) fail('Your latest commit is not on GitHub yet. Run "git push" first.');

console.log(`Releasing ${pkg.build.productName} ${version} to github.com/${owner}/${repo} (tag ${tag})`);

// ---- 1. Draft release ----
let release = await findRelease();
if (release && !release.draft) {
    const complete = release.assets.some(a => a.name === 'latest.yml');
    if (complete) fail(`${tag} is already published. Bump "version" in package.json (e.g. ${version} → next) and try again.`);
    console.log(`${tag} was published without all its files. Turning it back into a draft to repair it…`);
    release = await gh('PATCH', `/releases/${release.id}`, { draft: true });
}
if (!release) {
    console.log(`Creating draft release ${tag}…`);
    release = await gh('POST', '/releases', {
        tag_name: tag,
        target_commitish: head,
        name: version,
        draft: true,
        generate_release_notes: true,
    });
} else {
    console.log(`Reusing draft release ${tag}.`);
}

// ---- 2. Build + upload ----
run('npx vite build');
run('npx electron-builder --win --x64 --publish always');

// ---- 3. Verify, then publish ----
release = await gh('GET', `/releases/${release.id}`);
const uploaded = new Set(release.assets.filter(a => a.state === 'uploaded').map(a => a.name));
const missing = REQUIRED_ASSETS.filter(name => !uploaded.has(name));
if (missing.length) fail(`Upload incomplete, missing: ${missing.join(', ')}. The release is still a draft; run the command again.`);

release = await gh('PATCH', `/releases/${release.id}`, { draft: false, make_latest: 'true' });
console.log(`\n✔ Published ${release.html_url}`);
console.log('Installed apps will pick up this version within 6 hours (or on next launch).');
