# 📋 Activity Log - Permissions & What You See

## Overview
The Activity Log is a comprehensive audit trail that records every important action in the system. It helps you track who did what, when, and why.

---

## 🔐 Who Can Access

### ✅ Super Admin
- **Can View**: ALL activity across ALL branches
- **Can Export**: YES (CSV export)
- **Can Filter**: By any branch, action, role, date
- **Use Case**: System-wide oversight, compliance audits

### ✅ Branch Admin
- **Can View**: Activity ONLY in their branch
- **Can Export**: YES (CSV export of their branch data)
- **Can Filter**: By action, role, date (within their branch)
- **Use Case**: Branch management, team accountability

### ✅ Supervisor
- **Can View**: Activity ONLY in their branch (read-only)
- **Can Export**: NO
- **Can Filter**: By action, role, date (within their branch)
- **Use Case**: Monitor team activity, understand changes
- **Limitation**: Cannot download data, view only

### ❌ Guard
- **Can View**: NO
- **Can Export**: NO
- **Reason**: Guards should focus on patrol duties, not system administration

---

## 📊 What Gets Logged

### Every action creates a log entry with:
1. **Timestamp** - When it happened (date & time)
2. **Action** - What was done (e.g., "guard.create", "assignment.cancel")
3. **Actor** - Who did it (role + ID)
4. **Target** - What was affected (type + ID)
5. **Details** - Specific data (name, settings, etc.)
6. **Reason** - Why (if provided, e.g., cancellation reason)

---

## 🎯 Actions That Are Logged

### Guards
- ✅ **guard.create** - New guard added
  - Details: Name, supervisor ID
  - 🔒 PIN is NEVER logged
- ✅ **guard.update** - Guard details changed
  - Details: Name, supervisor, pinChanged flag
  - 🔒 New PIN is NEVER logged
- ✅ **guard.deactivate** - Guard removed
  - Details: Name, supervisor before deletion

### Assignments
- ✅ **assignment.create** - New patrol assignment created
  - Details: Guard ID, checkpoint IDs, start/end time, mode, round count
- ✅ **assignment.cancel** - Assignment cancelled
  - Details: Reason for cancellation
- ✅ **assignment.reassign** - Assignment moved to different guard
  - Details: From guard, to guard, timing (before_start or mid_shift), reason

### Checkpoints
- ✅ **checkpoint.create** - New checkpoint added
  - Details: Name, location, latitude, longitude
- ✅ **checkpoint.update** - Checkpoint modified
  - Details: Name, location, description
- ✅ **checkpoint.delete** - Checkpoint removed
  - Details: Name, location before deletion

### Settings
- ✅ **settings.update** - System settings changed
  - Details: Patrol mode (FREE/SCHEDULED), schedule config
  - Shows what was changed and when

### Incidents
- ✅ **incident.create** - Incident reported
  - Details: Guard ID, checkpoint ID, comment, image count
  - 🔒 Image data is NOT logged (too large)
- ✅ **incident.delete** - Incident removed
  - Details: Guard ID, checkpoint ID before deletion

---

## 🔍 How to Use Filters

### Search Bar
- Searches in: Action name, reason field, details
- Example: Search "john" to find all actions related to guard John

### Action Filter
- Filter by specific action type
- Example: Select "guard.create" to see only guard creations

### Actor Role Filter
- Filter by who performed the action
- Options: Admin, Super Admin, Supervisor, Guard, System
- Example: Select "supervisor" to see what supervisors did

### Target Type Filter
- Filter by what was affected
- Options: Guard, Checkpoint, Assignment, Settings, Incident
- Example: Select "assignment" to see all assignment-related actions

### Date Range
- **Date From**: Show actions from this date onwards
- **Date To**: Show actions up to this date
- Example: Set "Date From" to last Monday to see this week's activity

---

## 📈 Statistics Cards

### Total Actions
- Count of all logged actions in your branch
- Lifetime total since system start

### Last 24 Hours
- Actions performed in the past day
- Useful for daily monitoring

### Top Action
- Most frequently performed action
- Shows what your team does most

### Most Active Role
- Which role (admin/supervisor/guard) is most active
- Helps understand team dynamics

---

## 💾 CSV Export (Admin Only)

### What Gets Exported
- All filtered activity logs (up to 10,000 entries)
- Columns: Date, Action, Actor Role, Actor ID, Target Type, Target ID, Reason, Details
- File name: `activity-log-{timestamp}.csv`

### When to Export
- Monthly reports for management
- Compliance audits
- Incident investigation
- Team performance analysis

### How to Export
1. Apply desired filters (optional)
2. Click "Export CSV" button
3. File downloads automatically
4. Open in Excel or Google Sheets

---

## 🔒 Security & Privacy

### What is NEVER Logged
- ❌ Guard PINs (plaintext or hashed)
- ❌ Admin passwords
- ❌ Reset tokens
- ❌ Invite tokens
- ❌ Image data (file size too large)
- ❌ Any field matching: pin, password, token, secret

### Automatic Sanitization
- Activity logging utility automatically removes sensitive fields
- Even if code accidentally tries to log a PIN, it's stripped out
- Details field is always safe to view

### Branch Isolation
- Admins can ONLY see their own branch activity
- Super Admin can see all branches
- Database-level enforcement (not just UI hiding)

---

## 📋 Common Use Cases

### 1. Investigate Guard Deletion
**Scenario**: "Who deleted guard John Doe?"

**Steps**:
1. Go to Activity Log
2. Set Action filter to "guard.deactivate"
3. Search for "John Doe"
4. Click "Details" to see who did it and when

### 2. Track Assignment Changes
**Scenario**: "Show me all assignment cancellations this week"

**Steps**:
1. Go to Activity Log
2. Set Action filter to "assignment.cancel"
3. Set Date From to Monday
4. Review reasons in table

### 3. Monitor Supervisor Activity
**Scenario**: "What has supervisor Sarah been doing?"

**Steps**:
1. Go to Activity Log
2. Set Actor Role to "supervisor"
3. If you know Sarah's ID, filter by that
4. Review all actions

### 4. Audit Settings Changes
**Scenario**: "Who changed patrol mode and when?"

**Steps**:
1. Go to Activity Log
2. Set Action filter to "settings.update"
3. Click "Details" on entries to see what changed
4. Review before/after values

### 5. Monthly Compliance Report
**Scenario**: "Export all activity for last month"

**Steps**:
1. Go to Activity Log
2. Set Date From to 1st of last month
3. Set Date To to last day of last month
4. Click "Export CSV"
5. Submit to compliance team

---

## 🎨 Badge Colors Explained

### Action Badges
- 🟢 **Green** - Create actions (new guard, assignment, checkpoint)
- 🔵 **Blue** - Update actions (edited details)
- 🔴 **Red** - Delete/Deactivate actions (removed items)
- 🟠 **Orange** - Cancel actions (cancelled assignments)
- 🟣 **Purple** - Reassign actions (moved assignments)

### Role Badges
- 🔷 **Indigo** - Admin or Super Admin
- 🔵 **Cyan** - Supervisor
- 🟢 **Teal** - Guard
- ⚫ **Gray** - System (automated actions)

---

## 💡 Tips & Best Practices

### For Admins
1. **Review daily** - Check "Last 24 Hours" stat each morning
2. **Export monthly** - Keep CSV backups for records
3. **Use filters** - Don't scroll through everything, filter first
4. **Check reasons** - Cancellation/reassignment reasons provide context

### For Supervisors
1. **Monitor your team** - Filter by guards under your supervision
2. **Learn from patterns** - See what actions happen most
3. **Ask questions** - If something looks odd, ask the admin
4. **Document issues** - Screenshot logs for incident reports

### For Super Admins
1. **Cross-branch comparison** - See which branches are most active
2. **Identify training needs** - High error rates? More training needed.
3. **Spot anomalies** - Unusual activity patterns might indicate issues
4. **Audit compliance** - Ensure all branches follow procedures

---

## ❓ FAQ

**Q: Can I delete log entries?**  
A: No. Logs are permanent for audit trail integrity.

**Q: Can guards see the activity log?**  
A: No. Only admins and supervisors.

**Q: How long are logs kept?**  
A: Forever. Disk space permitting.

**Q: Can I see WHO specifically (name)?**  
A: You see role + ID. Match ID to user in Staff page.

**Q: What if I see suspicious activity?**  
A: Screenshot it, export CSV, contact super admin immediately.

**Q: Can supervisors export logs?**  
A: No. View only. This prevents data leaks.

**Q: Are failed login attempts logged?**  
A: Not yet. Future enhancement.

**Q: Can I search by guard name?**  
A: Yes! Use the search bar.

---

## 🚀 Future Enhancements

Planned improvements:
- [ ] Email notifications for critical actions
- [ ] Real-time activity feed
- [ ] Advanced analytics dashboard
- [ ] Custom report builder
- [ ] Scheduled CSV exports
- [ ] Login/logout tracking
- [ ] Failed attempt logging
- [ ] Retention policies (auto-archive old logs)

---

**Last Updated**: December 27, 2026  
**Version**: 1.0  
**Contact**: Support team for questions
