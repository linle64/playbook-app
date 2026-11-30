# Design: Agent access over MCP

- Official `@modelcontextprotocol/sdk` (`McpServer` + `WebStandardStreamableHTTPServerTransport`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`), one server per request; fits Vercel functions.
- `agent_resolve_token(hash)` (service role) returns the user id and stamps `last_used_at`. From then on the route uses the service role, so isolation is explicit: every query filters by that user id, and the SQL helpers `match_entries_for`, `mark_used_for`, `consume_rate_limit_for` take `p_user`.
- Tokens: `agent_tokens` with RLS; users may only update `revoked_at` (column grant).
- `/api/mcp` is excluded from the proxy (no cookie session to refresh).
- Migration: `20261130000001_agent_access.sql` (also adds `entries.source`).
