/**
 * Host half of the "plugin release notes" bundle.
 *
 * Serves one authenticated Fetch route that answers, for an installed registry
 * bundle, what changed between its installed version and the newest published
 * version. It resolves the newest version from the npm registry, then reads the
 * release notes in order: that version's CHANGELOG.md from the public npm file
 * CDNs, else the matching GitHub Release body. Results are kept in a small
 * in-memory TTL cache; nothing is written to disk or to the session log.
 */

const MAX_CHANGELOG_BYTES = 256 * 1024
const FETCH_TIMEOUT_MS = 8000
const CACHE_TTL_MS = 5 * 60 * 1000

const LATEST_SOURCES = (name) => [
  `https://registry.npmjs.org/${name}/latest`,
  `https://registry.npmmirror.com/${name}/latest`,
]

const CHANGELOG_SOURCES = (name, version) => [
  `https://cdn.jsdelivr.net/npm/${name}@${version}/CHANGELOG.md`,
  `https://unpkg.com/${name}@${version}/CHANGELOG.md`,
  `https://registry.npmmirror.com/${name}/${version}/files/CHANGELOG.md`,
]

const DSH_GITHUB_RELEASES = 'https://api.github.com/repos/deepseek-ai/deepseek-harness/releases'

const cache = new Map()

export const inject = ['connection']

export function apply(ctx) {
  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: '/api/plugin-release-notes',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: (request) => handle(ctx, request),
    })
    return () => {
      void dispose()
    }
  })

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: '/api/dsh-release-notes',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: (request) => handleDshReleaseNotes(ctx, request),
    })
    return () => {
      void dispose()
    }
  })
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

async function handle(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return json(400, { status: 'error', reason: 'invalid-request' })
  }

  const name = String(body?.name ?? '').trim()
  const installed = String(body?.version ?? '').trim()

  if (!name) return json(400, { status: 'error', reason: 'missing-name' })
  if (
    name.length > 200 ||
    /\s/.test(name) ||
    /\.\./.test(name) ||
    /[^A-Za-z0-9@/._~-]/.test(name)
  ) {
    return json(400, { status: 'error', reason: 'invalid-name' })
  }

  try {
    const info = await packageInfo(name)
    if (info === null) return json(200, { status: 'none', reason: 'network' })
    if (installed && !isNewer(info.version, installed)) {
      return json(200, { status: 'none', reason: 'up-to-date', version: info.version })
    }

    const markdown = await releaseNotes(name, info.version, info.repository)
    if (markdown === null) {
      return json(200, { status: 'none', reason: 'no-release-notes', version: info.version })
    }
    return json(200, { status: 'found', version: info.version, markdown })
  } catch {
    return json(502, { status: 'error', reason: 'fetch-failed' })
  }
}

function cached(key, loader) {
  const hit = cache.get(key)
  if (hit && hit.expiresAt > Date.now()) return hit.value
  return loader().then((value) => {
    cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS })
    if (cache.size > 200) {
      const first = cache.keys().next().value
      if (first) cache.delete(first)
    }
    return value
  })
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** The newest published version and its repository, from the first registry that answers. */
async function packageInfo(name) {
  return cached(`info:${name}`, async () => {
    for (const url of LATEST_SOURCES(name)) {
      try {
        const response = await fetchWithTimeout(url, {
          headers: { accept: 'application/json', 'user-agent': 'DSH-plugin-release-notes/1.0' },
          redirect: 'follow',
        })
        if (!response.ok) continue
        const data = await response.json()
        const version = String(data?.version ?? '').trim()
        if (version) {
          return {
            version,
            repository: data?.repository?.url ?? data?.repository ?? null,
          }
        }
      } catch {
        // try the next source
      }
    }
    return null
  })
}

/** A GitHub `owner/repo` from a repository URL, or null when it is not GitHub. */
function githubOwnerRepo(repository) {
  const raw = String(repository ?? '').replace(/^git\+/, '').replace(/\.git$/, '').replace(/\/+$/, '')
  const match = /github\.com\/([^/]+\/[^/]+)/i.exec(raw)
  return match ? match[1] : null
}

/** The body of the GitHub Release tagged for this version, or null. */
async function githubReleaseBody(ownerRepo, version) {
  const tags = [version, `v${version}`]
  for (const tag of tags) {
    const url = `https://api.github.com/repos/${ownerRepo}/releases/tags/${encodeURIComponent(tag)}`
    try {
      const response = await fetchWithTimeout(url, {
        headers: {
          accept: 'application/vnd.github+json',
          'user-agent': 'DSH-plugin-release-notes/1.0',
        },
      })
      if (!response.ok) continue
      const data = await response.json()
      const body = String(data?.body ?? '').trim()
      if (body) return body
    } catch {
      // try the next tag
    }
  }
  return null
}

async function releaseNotes(name, version, repository) {
  const cdns = await cached(`changelog:${name}@${version}`, async () => {
    for (const url of CHANGELOG_SOURCES(name, version)) {
      let text
      try {
        const response = await fetchWithTimeout(url, {
          headers: {
            accept: 'text/markdown, text/plain, */*',
            'user-agent': 'DSH-plugin-release-notes/1.0',
          },
          redirect: 'follow',
        })
        if (!response.ok) continue
        const type = response.headers.get('content-type') ?? ''
        if (/json/i.test(type)) continue
        text = await response.text()
      } catch {
        continue
      }
      const trimmed = text.trim()
      if (!trimmed) continue
      return trimmed.length > MAX_CHANGELOG_BYTES ? trimmed.slice(0, MAX_CHANGELOG_BYTES) : trimmed
    }
    return null
  })

  if (cdns !== null) return cdns

  const ownerRepo = githubOwnerRepo(repository)
  if (ownerRepo === null) return null
  return cached(`github:${ownerRepo}@${version}`, () => githubReleaseBody(ownerRepo, version))
}

/** The newest non-draft DeepSeek Harness release and its notes. */
async function fetchDshRelease() {
  return cached('dsh-release', async () => {
    const response = await fetchWithTimeout(`${DSH_GITHUB_RELEASES}?per_page=3`, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'DSH-plugin-release-notes/1.0',
      },
    })
    if (!response.ok) return null
    const list = await response.json()
    const release = Array.isArray(list) ? list.find((item) => item && !item.draft && item.body) : null
    if (!release) return null
    const version = String(release.tag_name ?? '').replace(/^dsh-v/, '').replace(/^v/, '')
    return { version, markdown: String(release.body ?? '').slice(0, MAX_CHANGELOG_BYTES) }
  })
}

async function handleDshReleaseNotes() {
  try {
    const release = await fetchDshRelease()
    if (release === null) return json(200, { status: 'none', reason: 'no-release' })
    return json(200, { status: 'found', version: release.version, markdown: release.markdown })
  } catch {
    return json(502, { status: 'error', reason: 'fetch-failed' })
  }
}

function parseVersion(input) {
  const s = String(input ?? '').trim().replace(/^v/i, '')
  const [core, ...rest] = s.split('-')
  const nums = core.split('.').map((part) => {
    const n = Number.parseInt(part, 10)
    return Number.isFinite(n) ? n : 0
  })
  return { nums, pre: rest.join('-') }
}

function isNewer(a, b) {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  const len = Math.max(pa.nums.length, pb.nums.length)
  for (let i = 0; i < len; i += 1) {
    const x = pa.nums[i] ?? 0
    const y = pb.nums[i] ?? 0
    if (x !== y) return x > y
  }
  const aIsPre = pa.pre !== ''
  const bIsPre = pb.pre !== ''
  if (aIsPre !== bIsPre) return bIsPre
  return false
}
