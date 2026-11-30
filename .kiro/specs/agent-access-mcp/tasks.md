# Tasks: Agent access over MCP

- [x] 1. Migration: `entries.source`, `agent_tokens`, `*_for` SQL helpers, service-role grants
- [x] 2. Token helpers (generate, hash, prefix, bearer parsing) + unit tests
- [x] 3. `/api/mcp` route with the four tools
- [x] 4. "Connect an agent" panel: create (shown once), list with last use, revoke
- [x] 5. End-to-end: full tool flow, revoke → 401, cross-user isolation, anonymous users blocked
- [x] 6. Live check: unknown token → 401; Muse connected with a real token
- [ ] 7. Phase 2: OAuth 2.1
