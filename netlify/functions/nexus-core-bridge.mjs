import { createHash, createPrivateKey, randomUUID, sign } from 'node:crypto'
import { requireAdmin } from './_admin-auth.mjs'

const CORE_ORIGIN = 'https://nexus-core-api.goclearonline.cc'
const ISSUER = 'nexus-os-v2-admin-bridge'
const AUDIENCE = 'nexus-core-api'
const KID = 'nexus-primary-admin-r1'
const ROLES = new Set(['admin', 'operator', 'super_admin'])
const READ_PREFIXES = [
  '/agents', '/businesses', '/capabilities', '/model-profiles', '/operator/context',
  '/connect/', '/commerce/', '/finance/', '/trading/', '/systems/', '/research/',
  '/research-room/', '/nova/', '/hub/', '/portfolio/', '/media/', '/google/',
  '/compute/budget', '/rea/program', '/deploy/activity', '/version',
]
const WRITE_ROUTES = new Set(['POST /connect/providers/nous/authorization'])
const json = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) })
const b64url = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
const canonicalBody = (body) => body === undefined ? '' : JSON.stringify(body)

function signingKey() {
  const encoded = process.env.NEXUS_CORE_BRIDGE_PRIVATE_KEY_B64 || ''
  if (!encoded) return null
  const der = Buffer.from(encoded, 'base64')
  if (der.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) throw new Error('invalid bridge key encoding')
  const key = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('invalid bridge signing key type')
  return key
}

function allowed(method, path) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\r\n]/.test(path)) return false
  try {
    const parsed = new URL(path, CORE_ORIGIN)
    if (parsed.origin !== CORE_ORIGIN || parsed.pathname !== path.split('?')[0]) return false
  } catch { return false }
  const pathname = path.split('?')[0]
  if (pathname.startsWith('/router/') || pathname.startsWith('/rea/engineering/') || pathname === '/health' || pathname === '/ready') return false
  if (WRITE_ROUTES.has(`${method} ${pathname}`)) return true
  return method === 'GET' && READ_PREFIXES.some((prefix) => pathname === prefix.replace(/\/$/, '') || pathname.startsWith(prefix))
}

function assertion(key, admin, method, path, body) {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url({ alg: 'ES256', kid: KID, typ: 'JWT' })
  const digest = createHash('sha256').update(canonicalBody(body)).digest('hex')
  const claims = b64url({
    iss: ISSUER, aud: AUDIENCE, sub: admin.userId, email: admin.email,
    role: 'authenticated', primary_admin_role: admin.role, iat: now, exp: now + 25, jti: randomUUID(),
    request: { method, path, body_sha256: digest },
  })
  const signingInput = `${header}.${claims}`
  return `${sign('sha256', Buffer.from(signingInput), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
    .replace(/^/, `${signingInput}.`)
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' })
  const admin = await requireAdmin(event)
  if (!admin.ok) return json(admin.statusCode, { error: admin.error })
  if (!admin.email || !ROLES.has(admin.role)) return json(403, { error: 'active_admin_identity_required' })
  let request
  try { request = JSON.parse(event.body || '') } catch { return json(400, { error: 'invalid_json' }) }
  const method = String(request?.method || '').toUpperCase()
  const path = String(request?.path || '')
  const body = request?.body
  if (!allowed(method, path)) return json(403, { error: 'core_route_not_permitted' })
  if (Buffer.byteLength(canonicalBody(body)) > 256_000) return json(413, { error: 'request_body_too_large' })
  let key
  try { key = signingKey() } catch { return json(503, { error: 'bridge_configuration_invalid' }) }
  if (!key) return json(503, { error: 'bridge_configuration_missing' })
  const token = assertion(key, admin, method, path, body)
  const target = new URL(path, CORE_ORIGIN)
  if (target.origin !== CORE_ORIGIN || target.pathname !== path.split('?')[0]) return json(400, { error: 'invalid_core_path' })
  const upstream = await fetch(target, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
    ...(method === 'POST' ? { body: canonicalBody(body) ?? '{}' } : {}),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null)
  if (!upstream) return json(502, { error: 'core_unavailable' })
  const text = await upstream.text().catch(() => '')
  if (Buffer.byteLength(text) > 2_000_000) return json(502, { error: 'core_response_too_large' })
  let data
  try { data = text ? JSON.parse(text) : null } catch { data = { error: 'invalid_core_response' } }
  return json(upstream.status, data)
}

export const _bridgeTest = { allowed }
