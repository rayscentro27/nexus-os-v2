import { test, expect } from '@playwright/test'

const projectRef = 'primary-admin-fixture'
const session = {
  access_token: 'fixture-primary-admin-access-token', refresh_token: 'fixture-refresh-token', token_type: 'bearer',
  expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'fixture-owner', aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
}

test('authenticated company Admin exposes Nexus Connect, starts the Nous authorization flow, and opens Media', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(({ projectRef, session }) => localStorage.setItem(`sb-${projectRef}-auth-token`, JSON.stringify(session)), { projectRef, session })
  await page.route(`https://${projectRef}.supabase.co/auth/v1/user**`, route => route.fulfill({ json: session.user }))
  await page.route(`https://${projectRef}.supabase.co/rest/v1/admin_users**`, route => route.fulfill({ json: [{ id: session.user.id, role: 'admin', active: true }] }))
  await page.route('**/.netlify/functions/admin-nexus-state', route => route.fulfill({ json: { areas: {}, generated_at: new Date().toISOString(), age_seconds: 0, freshness: 'LIVE' } }))
  const requests: string[] = []
  await page.route('**/.netlify/functions/nexus-core-bridge', async route => {
    const request = route.request().postDataJSON() as { method: string; path: string }
    requests.push(`${request.method} ${request.path}`)
    let body: unknown = {}
    let status = 200
    if (request.path === '/connect/directory') body = { providers: [{ provider_id: 'nous', name: 'Nous Research', authorization: 'Hermes Portal' }] }
    if (request.path === '/connect/providers/nous/status') body = { authorization_state: 'PORTAL_SESSION_ABSENT', account_identity: null, subscription_entitlements: null, capabilities: [] }
    if (request.path === '/connect/providers/nous/authorization') { status = 202; body = { state: 'WAITING_FOR_OWNER', session_id: 'fixture-auth-session', instructions: 'Complete the official Nous Portal sign-in on the Nexus host.' } }
    if (request.path === '/portfolio/properties') body = { properties: [{ property_id: 'canonical-media-fixture', name: 'Existing Media Property', state: 'ACTIVE' }] }
    await route.fulfill({ status, json: body })
  })

  await page.goto('/admin/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Nexus Connect' })).toBeVisible()
  await page.getByRole('button', { name: 'Nexus Connect' }).click()
  await expect(page.getByTestId('connect-provider-directory')).toContainText('Nous Research')
  await expect(page.getByTestId('nous-connection-state')).toContainText('PORTAL_SESSION_ABSENT')
  await page.getByTestId('nous-authorize').click()
  await expect(page.getByTestId('nous-authorization-result')).toContainText('WAITING_FOR_OWNER')
  await expect.poll(() => requests).toContain('POST /connect/providers/nous/authorization')

  await page.getByRole('button', { name: 'Media', exact: true }).click()
  await expect(page.getByTestId('media-properties')).toContainText('Existing Media Property')
  expect(requests).toContain('GET /portfolio/properties')

  for (const [label, pageId, endpoints] of [
    ['Nova', 'nova', ['/nova/chat/sessions']],
    ['Research', 'research', ['/research/programs', '/research/search/providers']],
    ['Finance', 'finance', ['/finance/reports?limit=20', '/finance/goals']],
    ['Trading', 'trading-engine', ['/trading/desk', '/trading/risk/policy']],
    ['Commerce', 'business-hub', ['/commerce/overview', '/commerce/inbox']],
    ['Systems', 'systems', ['/systems/overview', '/systems/resources']],
  ] as const) {
    await page.getByRole('complementary').getByRole('button', { name: new RegExp(label) }).click()
    await expect(page.getByTestId(`core-service-${pageId}`)).toBeVisible()
    await expect.poll(() => endpoints.every(path => requests.includes(`GET ${path}`))).toBe(true)
  }
})
