# Provider credential encryption key rotation

Provider API credentials stored in PostgreSQL are encrypted with AES-256-GCM using `PROVIDER_CREDENTIAL_ENCRYPTION_KEY`. The application does not support multiple active wrapping keys. Rotate the key with a controlled maintenance window:

1. Back up PostgreSQL and securely generate a new 32-byte key encoded as canonical Base64. Keep both keys in a secret manager; do not paste them into tickets, shell history, or logs.
2. Stop application instances and background workers so no credential writes race the rotation. Keep the old `PROVIDER_CREDENTIAL_ENCRYPTION_KEY` configured until the command succeeds.
3. Run the command with `DATABASE_URL`, `OLD_PROVIDER_CREDENTIAL_ENCRYPTION_KEY` set to the current key, and `NEW_PROVIDER_CREDENTIAL_ENCRYPTION_KEY` set to the new key:

   ```sh
   npm run provider-credentials:rotate
   ```

   The command locks the credential rows, decrypts and validates every stored value before updating any row, then re-encrypts all values in one database transaction. A decryption or encryption failure rolls back the transaction. It logs only the number of updated credentials.
4. After success, replace `PROVIDER_CREDENTIAL_ENCRYPTION_KEY` on every application instance with the new key, then restart the application. Verify provider configuration and run a real provider verification for each configured provider.
5. Retain the old key only in the separately protected recovery process until the new deployment and credential checks are confirmed. Then destroy it according to the organization's key-retention policy.

The command must not be run concurrently with application writes. If an instance is left running, it may store a credential encrypted with the old key after the rotation commits; stop all writers and repeat the rotation before switching keys. The database connection used for this procedure must target the same PostgreSQL database as production.

The command has not been run against a live database in this environment because `DATABASE_URL` is not configured.
