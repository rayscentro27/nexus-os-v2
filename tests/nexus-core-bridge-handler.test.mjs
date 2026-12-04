import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHash, generateKeyPairSync, verify } from 'node:crypto'

const originalEnv = { ...process.env }
const response = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const keyPair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const privateDer = keyPair.privateKey.export({ format: 'der', type: 'pkcs8' })
const b64urlJson = value => JSON.parse(Buffer.from(value, 'base64url').toString())

describe('Nexus Core BFF assertion', () => {
  afterEach(() => { vi.restoreAllMocks(); process.env = { ...originalEnv } })

  it('checks the authenticated primary role and sends a request-bound assertion only to the fixed Core origin', async () => {
    process.env.VITE_SUPABASE_URL = 'https://primary-admin.supabase.co'
    process.env.VITE_SUPABASE_ANON_KEY = 'fixture-anon'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-role-key'
    process.env.NEXUS_CORE_BRIDGE_PRIVATE_KEY_B64 = Buffer.from(privateDer).toString('base64')
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      calls.push({ url: String(url), options })
      if (String(url).includes('/auth/v1/user')) return response({ id: 'admin-123', email: 'owner@example.com' })
      if (String(url).includes('/rest/v1/admin_users')) return response([{ role: 'admin', active: true }])
      if (String(url).startsWith('https://nexus-core-api.goclearonline.cc')) return response({ authorization_state: 'PORTAL_SESSION_ABSENT' })
      throw new Error(`unexpected target ${url}`)
    }))
    const { handler } = await import('../netlify/functions/nexus-core-bridge.mjs')
    const result = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer primary-session' }, body: JSON.stringify({ method: 'GET', path: '/connect/providers/nous/status' }) })
    expect(result.statusCode).toBe(200)
    expect(JSON.parse(result.body).authorization_state).toBe('PORTAL_SESSION_ABSENT')
    expect(calls[2].url).toBe('https://nexus-core-api.goclearonline.cc/connect/providers/nous/status')
    const token = calls[2].options.headers.authorization.slice('Bearer '.length)
    expect(token).not.toContain('primary-session')
    const [header, claims, signature] = token.split('.')
    expect(b64urlJson(header)).toMatchObject({ alg: 'ES256', kid: 'nexus-primary-admin-r1', typ: 'JWT' })
    const decoded = b64urlJson(claims)
    expect(decoded).toMatchObject({ iss: 'nexus-os-v2-admin-bridge', aud: 'nexus-core-api', sub: 'admin-123', email: 'owner@example.com', primary_admin_role: 'admin' })
    expect(decoded.request).toMatchObject({ method: 'GET', path: '/connect/providers/nous/status', body_sha256: createHash('sha256').update('').digest('hex') })
    expect(verify('sha256', Buffer.from(`${header}.${claims}`), { key: keyPair.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true)
    expect(result.body).not.toContain(token)
  })

  it('fails closed for inactive role state and disallowed mutations before contacting Core', async () => {
    process.env.VITE_SUPABASE_URL = 'https://primary-admin.supabase.co'
    process.env.VITE_SUPABASE_ANON_KEY = 'fixture-anon'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-role-key'
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      calls.push(String(url))
      if (String(url).includes('/auth/v1/user')) return response({ id: 'member', email: 'member@example.com' })
      if (String(url).includes('/admin_users')) return response([])
      if (String(url).includes('/tenant_memberships')) return response([])
      return response({})
    }))
    const { handler } = await import('../netlify/functions/nexus-core-bridge.mjs')
    const denied = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ method: 'POST', path: '/connect/providers/nous/authorization', body: {} }) })
    expect(denied.statusCode).toBe(403)
    expect(calls.some(url => url.startsWith('https://nexus-core-api'))).toBe(false)
  })
})
