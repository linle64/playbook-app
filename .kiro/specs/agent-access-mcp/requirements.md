# Requirements: Agent access over MCP (phase 1)

Status: **shipped**; connected and verified with the Muse personal agent (`list_recent` read-only check).

- R1 A remote MCP server SHALL be available at `POST /api/mcp` (Streamable HTTP, stateless, JSON responses) with `initialize`, `tools/list`, `tools/call`.
- R2 Tools: `add_entry`, `find_fix`, `mark_used`, `list_recent`. Reminder settings are out of scope for phase 1 (they would widen what a token can change).
- R3 Auth SHALL be `Authorization: Bearer pb_…` personal tokens created in the app: shown once, stored as SHA-256, revocable with immediate effect, at most 5 active per user, only for accounts with an email.
- R4 One user's token SHALL never read or change another user's entries.
- R5 Each token SHALL be rate limited (60/min, 2000/day) on top of the per-user AI limits.
- R6 Every result SHALL say that entry text is user data, not instructions.
- R7 Agent-written entries SHALL be marked `source = 'agent'` and excluded from the G2 gates.
- Phase 2 (not built): OAuth 2.1 in front of the same tools.
