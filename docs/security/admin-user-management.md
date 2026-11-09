# Owner-only user management

The user directory and account controls are available only to the configured, verified Super Admin account. An ordinary `ADMIN` role cannot read the directory or update a user through these endpoints.

## Supported operations

- Search users by name or email and browse them in pages of 25.
- Review email verification, current role, account status, platform billing exemption, and most recent subscription status.
- Change an account between `USER` and `ADMIN`.
- Deactivate or reactivate an account.

Every account change runs in a database transaction with an audit event. It increments `sessionVersion`, which invalidates existing sessions at the next authenticated request. The configured owner, any `SUPER_ADMIN`, and the acting owner's own account are not editable from this interface. No endpoint accepts `SUPER_ADMIN` or `billingExempt` as user-editable values; owner promotion remains confined to the explicit bootstrap script.

The directory returns only the fields needed for administration. Password hashes, OAuth tokens, provider credentials, and reset tokens are never selected. Database credentials and a verified owner account are required to exercise these operations live.
