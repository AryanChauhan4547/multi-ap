# Launch Checklist

## Developer
- [ ] `npx tsc --noEmit` passes
- [ ] `npm run lint` passes
- [ ] `npm run build` passes
- [ ] Migrations applied (`prisma migrate deploy`)

## Admin
- [ ] Owner account seeded
- [ ] Provider keys configured in admin settings
- [ ] Feature flags reviewed

## Cloud Account
- [ ] Cloud Run service deployed
- [ ] Neon DB provisioned + DATABASE_URL set
- [ ] R2 bucket + credentials set

## Mac Worker
- [ ] Ollama running with models
- [ ] `.env` configured with matching JWT secret
- [ ] `npm run build && npm start` succeeds
- [ ] Worker registers and heartbeats visible in admin

## GPU Worker
- [ ] (Optional) CLOUD_GPU_CONTROL_WEBHOOK_URL + TOKEN set

## Post-Launch
- [ ] Health endpoint green
- [ ] First chat + image generation verified
- [ ] Usage/quota tracking verified
