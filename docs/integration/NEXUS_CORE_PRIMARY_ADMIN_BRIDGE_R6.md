# Nexus Core integration in the canonical company Admin (R6)

## Decision

`goclearonline.cc/admin` remains the canonical company management interface. Nexus Core remains the operational backend and `nexus-core-admin.netlify.app` remains available as the diagnostic interface. This change uses the existing `admin-app` sub-build and does not move credentials, conversations, research records, or departmental data.

## Authentication boundary

The browser sends the existing primary Supabase access token only to same-origin Netlify functions. The BFF calls `requireAdmin`, which verifies that token with Supabase Auth and checks current `admin_users` or `tenant_memberships` role state. It mints an ES256 assertion bound to the exact Core method, path, and canonical JSON body, expiring in 25 seconds, with a unique `jti`. Core verifies the assertion, request binding, one-time use, allowed primary role, and its existing operator email allowlist. Browser code never receives a Core token or signing key.

Provision the following only after release approval, through the protected Netlify and Core runtime configuration channels:

- Primary Admin Netlify: `NEXUS_CORE_BRIDGE_PRIVATE_KEY_B64` (PKCS#8 DER P-256 private key, base64 encoded).
- Nexus Core runtime: `NEXUS_PRIMARY_ADMIN_BRIDGE_PUBLIC_KEY_B64` (matching SPKI DER public key, base64 encoded).
- Core's existing `NEXUS_ADMIN_OPERATOR_EMAILS` must already include the intended company Admin operator; do not broaden it automatically.

Generate a new pair in the approved secure provisioning session. Do not place key material in Git, chat, build artifacts, browser configuration, or this document. Roll back by removing the bridge public key from Core and private key from Netlify; legacy Core Admin authentication remains available.

## UI integration

- Nexus Connect and Media have primary Admin navigation entries.
- Nous authorization uses the existing Hermes Portal mechanism through the authenticated BFF. The browser receives only the provider action result and safe connection state.
- Nova, Research, Finance, Trading, Commerce, and Systems have live, read-only operational records panels backed by existing Nexus Core routes.
- Media reads canonical `/portfolio/properties` records. Creative Studio is retained in place with its own existing data and conversations.
- BFF write policy currently permits only `POST /connect/providers/nous/authorization`. Other operational API mutations remain unavailable through this bridge pending department-specific product approval.

## Verification and release

Pre-release verification is performed with local keys, isolated provider fixtures, unit tests, typechecking/build, and an authenticated browser fixture using a synthetic primary Admin session. No production credential, migration, or deployment is part of this branch work.

The coordinated production release is one owner approval covering both PRs, the key pair, and the sequence below. Feature-branch verification is local; the Core `verify` deployment workflow is main-only and was not dispatched. Primary Admin PR checks only run Netlify preview rule checks, not the production release.

1. Approve both PRs and generate a fresh P-256 pair in the protected provisioning session.
2. Provision the public key in Core and the private key in the primary Admin Netlify function environment. Preserve all existing secrets and credentials.
3. Merge/deploy the Core verifier first; verify health and existing Core Admin/Kaggle/Colab access. The new BFF cannot work until this verifier is active.
4. Merge/deploy the Admin application; verify authenticated company navigation, the Connect directory, department panels, Media properties, and Creative Studio.
5. As a separate owner decision, start Nous Portal authorization from the authenticated Connect page and complete the official provider consent. Confirm the browser shows safe pending/verified state; assign departmental capability grants only through their distinct owner action.

If checks fail, roll back the Admin application first, then remove the bridge key pair and roll back the Core verifier if necessary. Do not roll back unrelated Core or OS2 changes. Validate active primary Admin login, request signature/method/path/body rejection, Connect directory, Nous action, each department read panel, Media portfolio, existing Kaggle/Colab state, and Creative Studio. No production action has been performed in this branch work.

### R6 branch evidence

- Core public API authentication: 39 tests passed; server TypeScript build passed.
- Primary Admin auth/BFF/route tests: 10 tests passed.
- Authenticated Chrome browser fixture: 1 test passed across Connect, Nous start, Media, Nova, Research, Finance, Trading, Commerce, and Systems navigation/service calls.
- Primary Admin Vite build passed; the Admin app currently emits a 1.23 MB main JS chunk (298 KB gzip), so this integration adds no separate app bundle architecture.
- `npx tsc --noEmit` was also run and still reports existing errors in `NexusContext.createProject`, BusinessHubPage, ClientsPage, MarketingPage, and ReaPage. R6-added type errors were corrected. This baseline typecheck cleanup is not part of the bridge release.
- Fixture browser auth was synthetic; provider data and calls were mocked. No real owner credentials or provider authorization were used.
