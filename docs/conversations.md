# Saved conversation organization

Open **Workspace → Chat → Saved chats** to browse conversations in pages of 50 using **Load more chats**. Pinned conversations appear first, then chats sort by most recently updated with a stable ID tie-break. Each row supports renaming, pinning/unpinning, and archiving/restoring. Use **Show archived chats** to reopen or restore archived conversations. Archiving preserves messages and does not cancel a generation already in progress.

`GET /api/conversations?archived=false&cursor=<last-id>` returns `conversations` and `nextCursor` (null at the end). The cursor must belong to the signed-in user and the same archive view. Changing a title, pin, or archive state reloads the first page because it can change ordering. Concurrent changes from another tab may require Refresh to obtain the latest ordering.

These actions remain available to verified active accounts after trial/subscription expiry. Generation continues to require its existing plan checks. `PATCH /api/conversations` accepts a conversation ID and one or more of `title`, `pinned`, or `archived`; titles are trimmed and limited to 80 characters. It rejects unknown fields, oversized requests, untrusted origins, and excessive changes. The atomic update scopes both the conversation and active verified account identity. Another user's conversation returns the same 404 as a missing ID.

No migration is required: the existing conversation table already stores these fields. API behavior is covered with mocked persistence, including account isolation and invalid requests. PostgreSQL persistence and browser interaction still require integration verification.
