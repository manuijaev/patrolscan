# PatrolScan Railway Deployment Guide

## Current Status
- **Project**: loyal-curiosity
- **Service**: patrolscan
- **URL**: https://patrolscan-production.up.railway.app
- **Region**: Amsterdam (ams)
- **Account**: Guide Varil (varilguide@gmail.com)

## Deployment Architecture

### Services Needed:
1. **Backend Service** (patrol-backend) - Node.js API
2. **Frontend Service** (optional, can serve from backend) - React/Vite
3. **PostgreSQL Database**

## Setup Steps

### 1. Add PostgreSQL Database
Via Railway Dashboard:
1. Go to https://railway.com/project/loyal-curiosity
2. Click "+ New" button
3. Select "Database" → "PostgreSQL"
4. Database will auto-generate connection variables

### 2. Configure Backend Environment Variables

Already set:
- ✅ PORT=5000
- ✅ JWT_SECRET=(auto-generated)
- ✅ SUPER_ADMIN_EMAIL=varilguide@gmail.com
- ✅ SUPER_ADMIN_PASSWORD=SecurePatrolAdmin2026!

Still needed (set via Railway Dashboard or CLI):
```bash
# Database (auto-generated when you add PostgreSQL)
DATABASE_URL=(from PostgreSQL service)

# Or manually set:
DB_HOST=(from PostgreSQL service)
DB_PORT=5432
DB_NAME=(from PostgreSQL service)
DB_USER=(from PostgreSQL service)
DB_PASSWORD=(from PostgreSQL service)

# SMTP Email Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=varilguide@gmail.com
SMTP_PASS=(your Gmail app password)
SMTP_FROM="PatrolScan <varilguide@gmail.com>"

# App URL (frontend URL for password reset links)
APP_URL=https://patrolscan-production.up.railway.app
```

### 3. Configure Service for Backend

The service needs to:
1. Set root directory to `patrol-backend`
2. Use start command: `node src/server.js`
3. Install dependencies from `patrol-backend/package.json`

Via Railway Dashboard:
1. Go to Service Settings
2. Set "Root Directory" to `patrol-backend`
3. Build/Start commands should auto-detect from package.json

### 4. Database Migration

After PostgreSQL is added and backend is deployed:
```bash
# Connect to Railway and run migration
railway run --service patrolscan psql $DATABASE_URL -f migrations/add-pin-plaintext.sql
```

Or manually run seed:
```bash
railway run --service patrolscan npm run seed
```

### 5. Frontend Deployment Options

**Option A: Serve from Backend** (Recommended for now)
- Build frontend: `npm run build` (creates `dist/` folder)
- Copy `dist/` to `patrol-backend/public/`
- Backend serves static files from Express

**Option B: Separate Frontend Service**
- Create new service in Railway
- Point to root directory
- Build command: `npm run build`
- Start command: `npm run preview -- --host 0.0.0.0 --port $PORT`
- Set `VITE_API_URL` to backend URL

## Current Deployment Commands

```bash
# View logs
railway logs

# Check status
railway status

# Set environment variable
railway variables --set KEY="value"

# View all variables
railway variables

# Deploy (auto-deploys on git push)
git push origin master

# Manual redeploy
railway up
```

## Post-Deployment Checklist

- [ ] PostgreSQL database added
- [ ] Database connection variables set
- [ ] SMTP configuration set
- [ ] Root directory set to `patrol-backend`
- [ ] Database migrated/seeded
- [ ] Super admin account created
- [ ] Frontend accessible
- [ ] API endpoints responding
- [ ] Email notifications working

## Login Credentials

**Super Admin:**
- Email: varilguide@gmail.com
- Password: SecurePatrolAdmin2026!

## Troubleshooting

### Backend not starting
- Check logs: `railway logs`
- Verify DATABASE_URL is set
- Verify root directory is `patrol-backend`

### Database connection failed
- Ensure PostgreSQL service is running
- Check DATABASE_URL format: `postgresql://user:pass@host:port/dbname`

### Frontend not loading
- Check if backend is serving static files
- Verify APP_URL is set correctly
- Check CORS settings if separate frontend service

## URLs

- **Dashboard**: https://railway.com/project/loyal-curiosity
- **Service URL**: https://patrolscan-production.up.railway.app
- **API Health**: https://patrolscan-production.up.railway.app/api/health (after deployment)

