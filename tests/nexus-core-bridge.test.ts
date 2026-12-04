import { describe, expect, it } from 'vitest'
import { _bridgeTest } from '../netlify/functions/nexus-core-bridge.mjs'

describe('primary Admin to Nexus Core bridge route boundary', () => {
  it('permits the Core operational read surfaces needed by the company Admin', () => {
    for (const path of ['/connect/directory', '/connect/providers/nous/status', '/finance/reports?limit=20', '/trading/desk', '/commerce/status', '/systems/overview', '/research/programs', '/nova/chat/sessions', '/portfolio/properties']) {
      expect(_bridgeTest.allowed('GET', path), path).toBe(true)
    }
  })

  it('permits only the official Nous authorization start as a write', () => {
    expect(_bridgeTest.allowed('POST', '/connect/providers/nous/authorization')).toBe(true)
    expect(_bridgeTest.allowed('POST', '/commerce/intake')).toBe(false)
    expect(_bridgeTest.allowed('POST', '/connect/requests')).toBe(false)
    expect(_bridgeTest.allowed('POST', '/trading/tournament/run')).toBe(false)
  })

  it('rejects routing, provider inference, credentials and path traversal targets', () => {
    for (const path of ['/router/v1/chat/completions', '/rea/engineering/v1/chat/completions', '/health', '//evil.test/path', '/commerce/../finance/reports', '/connect/%2e%2e/secrets']) {
      expect(_bridgeTest.allowed('GET', path), path).toBe(false)
    }
    expect(_bridgeTest.allowed('PUT', '/finance/reports')).toBe(false)
  })
})
