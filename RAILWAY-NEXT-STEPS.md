# Railway Deployment - Next Steps

## ✅ Completed
- Logged into Railway as Guide Varil (varilguide@gmail.com)
- Linked to project "loyal-curiosity"
- Service is online at: https://patrolscan-production.up.railway.app
- All environment variables configured:
  - PORT=5000
  - JWT_SECRET (secure key)
  - SUPER_ADMIN_EMAIL=varilguide@gmail.com
  - SUPER_ADMIN_PASSWORD=SecurePatrolAdmin2026!
  - SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM
  - APP_URL=https://patrolscan-production.up.railway.app

## ⚠️ CRITICAL: Manual Steps Required

### Step 1: Configure Service Root Directory
**Current Issue**: Service is deploying from project root and serving static files with Caddy instead of running the Node.js backend.

**Fix via Railway Dashboard**:
1. Go to: https://railway.com/project/loyal-curiosity
2. Click on the "patrolscan" service
3. Go to "Settings" tab
4. Find "Root Directory" setting
5. Set to: `patrol-backend`
6. Click "Save" (this will trigger automatic redeploy)

**What this does**: Tells Railway to run the app from the `patrol-backend` folder where the Node.js API lives.

### Step 2: Add PostgreSQL Database
**Required**: Backend needs a database to store guards, admins, checkpoints, etc.

**Add via Railway Dashboard**:
1. In the same project page: https://railway.com/project/loyal-curiosity
2. Click the "+ New" button (top right or in canvas)
3. Select "Database"
4. Choose "PostgreSQL"
5. Wait for provisioning (~30 seconds)

**What happens**: Railway will automatically:
- Create DATABASE_URL variable
- Link it to your patrolscan service
- Provide connection details (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD)

### Step 3: Verify Deployment
After steps 1 & 2, the backend should automatically redeploy. Check:

```bash
# Check deployment status
railway status

# View logs
railway logs

# Test API endpoint
curl https://patrolscan-production.up.railway.app/api/health
```

### Step 4: Run Database Seed (After Backend is Running)
Once the backend is connected to PostgreSQL and running:

```bash
# Option A: Run seed script via Railway CLI
cd patrol-backend
railway run npm run seed

# Option B: Run migration SQL directly
railway run psql $DATABASE_URL -f migrations/add-pin-plaintext.sql
```

This will:
- Create all database tables
- Create the super admin account (varilguide@gmail.com)
- Set up initial data

## Expected Outcome

After completing all steps:
- ✅ Backend API running at: https://patrolscan-production.up.railway.app
- ✅ Database connected and seeded
- ✅ Can login as super admin
- ✅ Email notifications working
- ✅ Ready for frontend deployment

## Troubleshooting

### If backend still won't start after setting root directory:
1. Check logs: `railway logs`
2. Verify package.json exists in patrol-backend/
3. Verify start script: `node src/server.js`
4. Check all required env vars are set: `railway variables`

### If database connection fails:
1. Ensure PostgreSQL service is running in Railway dashboard
2. Check DATABASE_URL is set: `railway variables | grep DATABASE`
3. Verify backend can reach database (check logs for connection errors)

## Login After Deployment

**Admin Dashboard**: https://patrolscan-production.up.railway.app/admin-login
- Email: varilguide@gmail.com
- Password: SecurePatrolAdmin2026!

**Guard App**: https://patrolscan-production.up.railway.app/guard-login
- Guards will be created by admins and use 4-digit PINs

## Commands Reference

```bash
# Check status
railway status

# View logs (live)
railway logs

# List all variables
railway variables

# Set a variable
railway variables --set KEY="value"

# Open dashboard
railway open

# Manual redeploy
railway up

# Run command in Railway environment
railway run <command>
```

## Support

- Railway Dashboard: https://railway.com/project/loyal-curiosity
- Railway Docs: https://docs.railway.com
- Project Repo: https://github.com/varilguide-lang/patrolscan

