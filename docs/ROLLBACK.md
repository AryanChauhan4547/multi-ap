# Rollback

## App
- Revert to previous Cloud Run revision
- Or redeploy previous git commit

## Database
- `prisma migrate resolve --rolled-back <migration>`
- Restore from Neon backup

## Worker
- `launchctl unload ~/Library/LaunchAgents/com.omniai.local-worker.plist`
- Reinstall previous worker binary
