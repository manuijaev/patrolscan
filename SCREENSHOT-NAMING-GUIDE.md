# Screenshot Naming Guide for User Manual

To add screenshots to the user guide, please take screenshots and save them to the `public/` folder with these exact names:

## Required Screenshots

### Admin Section
1. **admin-dashboard.png** - Admin dashboard showing metrics and navigation
2. **guards-staff-tab.png** - Guards page with Staff and Guards tabs visible
3. **edit-staff-pending.png** - Edit staff form showing "Save & Resend Invite" button
4. **guards-tab.png** - Guards tab showing guard list with filters
5. **create-guard-modal.png** - Guard creation form with supervisor dropdown
6. **invite-supervisor-modal.png** - Modal that appears when no supervisors exist
7. **checkpoints-page.png** - Checkpoints list with QR codes
8. **create-assignment-modal.png** - Assignment creation form
9. **reports-page.png** - Reports interface with filters and data
10. **analytics-page.png** - Analytics dashboard (optional)

### Supervisor Section
11. **supervisor-dashboard.png** - Supervisor view with their guards
12. **supervisor-guards.png** - Supervisor's guards list

### Guard Section
13. **guard-login.png** - Guard PIN entry screen (mobile)
14. **guard-dashboard.png** - Guard mobile view with active assignment
15. **qr-scanner.png** - QR code scanner interface (mobile)
16. **incident-report.png** - Incident reporting form (mobile)

## Current Screenshot
- `Screenshot from 2026-12-29 01-35-24.png` → This appears to be the dashboard, please rename to `admin-dashboard.png`

## How to Rename
```bash
cd public
mv "Screenshot from 2026-12-29 01-35-24.png" admin-dashboard.png
```

## Tips for Taking Screenshots
- Use a consistent browser window size
- Clear any test data or sensitive information
- Use light/dark mode consistently
- Include navigation so users can orient themselves
- Capture modals with backdrop for context
- For mobile screens, use browser dev tools (F12 → Toggle device toolbar)

## After Adding Screenshots
The HTML file will automatically display them using these paths:
- `public/admin-dashboard.png`
- `public/guards-staff-tab.png`
- etc.
