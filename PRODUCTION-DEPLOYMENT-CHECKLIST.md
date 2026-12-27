# Production Deployment Not Updating - Troubleshooting

**Issue**: Changes pushed to GitHub but not showing on production after hard refresh and cache clear

**Latest Commit**: `f33f569` - LocationRadar moved to Checkpoints + scanner animations fixed

---

## Quick Checks

### 1. Check GitHub Repository
```bash
# Verify latest commit is on GitHub
git log --oneline -1
# Should show: f33f569 ✨ Move LocationRadar to Checkpoints page + Fix all scanner animations
```

**Current**: ✅ Code is on GitHub (both origin and varilguide repos)

### 2. Check Hosting Service Deployment

#### If using **Railway** (Backend):
1. Go to Railway dashboard
2. Click on **backend** service
3. Check "Deployments" tab
4. Latest deployment should show commit `f33f569` or `648921a` (backend changes)
5. If not, click "Redeploy" button

#### If using **Vercel** (Frontend):
1. Go to Vercel dashboard: https://vercel.com/dashboard
2. Find your project (patrolscan)
3. Check "Deployments" tab
4. Latest deployment should show commit `f33f569`
5. If not, click "Redeploy" button
6. **Important**: Check if it's deploying from correct branch (master)

#### If using **Netlify** (Frontend):
1. Go to Netlify dashboard: https://app.netlify.com/
2. Find your site
3. Check "Deploys" tab
4. Latest deploy should show commit `f33f569`
5. If not, trigger manual deploy
6. **Important**: Check if it's connected to correct repo and branch

### 3. Check Build Logs

If the service deployed but changes aren't showing:
- Check build logs for errors
- Look for "Build successful" message
- Verify all files were bundled

### 4. Check Browser

Even after hard refresh, some things might be cached:

**Chrome/Edge:**
```
1. Open DevTools (F12)
2. Go to Network tab
3. Check "Disable cache"
4. Hard refresh (Ctrl+Shift+R or Cmd+Shift+R)
```

**Firefox:**
```
1. Open DevTools (F12)
2. Go to Network tab  
3. Check "Disable HTTP cache"
4. Hard refresh (Ctrl+Shift+R or Cmd+Shift+R)
```

**Safari:**
```
1. Develop menu → Empty Caches
2. Hard refresh (Cmd+Option+R)
```

---

## Specific Checks for Your Changes

### Frontend Changes (Should be visible):
- [ ] Location radar animation in Checkpoints page (not in guard scanner)
- [ ] Scanner animations run smoothly (sweep line, brackets)
- [ ] Card flip animation works
- [ ] No styled-jsx errors (CSS moved to global)

### Backend Changes (Should be working):
- [ ] Supervisor can see dashboard without 500 errors
- [ ] Checkpoints show for all users in hierarchy
- [ ] Dashboard logging shows correct branchAdminId

---

## Force Rebuild Commands

### If your hosting has CLI:

**Vercel:**
```bash
# Install Vercel CLI if needed
npm i -g vercel

# Trigger redeploy
vercel --prod
```

**Netlify:**
```bash
# Install Netlify CLI if needed
npm i -g netlify-cli

# Trigger redeploy
netlify deploy --prod
```

**Railway:**
```bash
# Install Railway CLI if needed
npm i -g @railway/cli

# Trigger redeploy
railway up
```

---

## Check Deployment Environment Variables

Make sure these are set in your hosting service:

### Frontend (Vite/React):
- `VITE_API_URL` - Should point to your backend URL

### Backend (Node.js):
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - Your secret key
- `NODE_ENV=production`

---

## Verify Deployment URL

### Frontend:
1. Open: `https://patrolscan-production-af558a2c.up.railway.app`
2. Check browser console for errors
3. Check Network tab for 404s on JS/CSS files
4. Verify build hash in HTML (should be new)

### Backend:
1. Test endpoint: `https://your-backend.railway.app/api/checkpoints`
2. Should return 401 (not authenticated) or 200 (if logged in)
3. Check Railway logs for startup messages

---

## Common Issues

### Issue 1: Build Stuck on Old Commit
**Cause**: Auto-deploy not triggered or failed
**Fix**: 
- Go to hosting dashboard
- Click "Redeploy" or "Trigger Deploy"
- Select latest commit

### Issue 2: Build Succeeds But Changes Not Visible
**Cause**: CDN cache or service worker
**Fix**:
```javascript
// In browser console, run:
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(function(registrations) {
    for(let registration of registrations) {
      registration.unregister();
    }
  });
  location.reload(true);
}
```

### Issue 3: Wrong Branch Deployed
**Cause**: Hosting connected to different branch
**Fix**:
- Check hosting settings
- Ensure production is deploying from `master` branch
- Not `main`, `pre-v3-baseline`, or other branch

### Issue 4: Build Cache
**Cause**: Vite/Webpack cache
**Fix**: Add `--no-cache` to build command in hosting settings
```json
{
  "build": {
    "command": "npm run build -- --no-cache"
  }
}
```

---

## Nuclear Option: Force Clear Everything

If nothing works, try this sequence:

### On Hosting Service:
1. **Delete** the current deployment
2. **Disconnect** the GitHub integration
3. **Reconnect** GitHub (select correct repo and branch)
4. **Redeploy** from scratch

### On Your Machine:
```bash
# Clear local cache
rm -rf node_modules
rm -rf dist
rm -rf .vite

# Fresh install
npm install

# Test build locally
npm run build

# Verify dist folder has new files
ls -la dist/assets
```

---

## Verification Steps

After redeployment, verify:

### 1. Check Build Hash
```bash
# In browser console:
console.log(document.querySelector('script[src*="/assets/"]').src)
# Hash should be different from before
```

### 2. Check File Timestamps
```bash
# In Network tab, check Last-Modified header of JS files
# Should be recent (within last few minutes)
```

### 3. Check Specific Changes
- Open Checkpoints page
- Click "Capture Location" button
- Location radar should appear immediately
- Should NOT appear in guard QR scanner

---

## Contact Points

### Railway:
- Dashboard: https://railway.app/dashboard
- Docs: https://docs.railway.app/
- Status: https://status.railway.app/

### Vercel:
- Dashboard: https://vercel.com/dashboard
- Docs: https://vercel.com/docs
- Status: https://www.vercel-status.com/

### Netlify:
- Dashboard: https://app.netlify.com/
- Docs: https://docs.netlify.com/
- Status: https://www.netlifystatus.com/

---

## Quick Fix Workflow

**Step 1**: Check hosting dashboard
**Step 2**: Verify latest commit is deployed
**Step 3**: If not, click "Redeploy"
**Step 4**: Wait for build to complete (2-5 minutes)
**Step 5**: Hard refresh browser (Ctrl+Shift+R)
**Step 6**: Clear service workers (see Issue 2 above)
**Step 7**: Test specific features

---

**Most Likely Cause**: Frontend hosting hasn't redeployed yet. Check your hosting dashboard and trigger manual redeploy if needed.

**Commit to Deploy**: `f33f569`

**Last Updated**: December 27, 2026
