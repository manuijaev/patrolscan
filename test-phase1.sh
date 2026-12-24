#!/bin/bash

# Phase 1 API Tests - Super Admin, Admin, Supervisor Roles
# Run this after seeding the database and creating test accounts

API_URL="http://localhost:5000/api"
SUPER_EMAIL="kenyaniemmanuel44@gmail.com"
SUPER_PASS="Change-This-SecurePassword-123!"

echo "========================================="
echo "PHASE 1 API TESTS"
echo "========================================="
echo ""

# Step 1: Login as super-admin
echo "1. Login as super-admin..."
SUPER_RESPONSE=$(curl -s -X POST "$API_URL/auth/admin/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$SUPER_EMAIL\",\"password\":\"$SUPER_PASS\"}")

SUPER_TOKEN=$(echo $SUPER_RESPONSE | grep -o '"token":"[^"]*' | sed 's/"token":"//')
SUPER_USER=$(echo $SUPER_RESPONSE | grep -o '"user":{[^}]*}')

if [ -z "$SUPER_TOKEN" ]; then
  echo "❌ FAILED: Super-admin login failed"
  echo "Response: $SUPER_RESPONSE"
  exit 1
fi

echo "✅ PASSED: Super-admin logged in"
echo "   User data: $SUPER_USER"
echo ""

# Step 2: Super-admin invites an admin
echo "2. Super-admin invites an admin..."
INVITE_ADMIN=$(curl -s -X POST "$API_URL/admins" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPER_TOKEN" \
  -d '{"email":"test-admin@test.com","role":"admin"}')

if echo "$INVITE_ADMIN" | grep -q "Invite sent\|resent"; then
  echo "✅ PASSED: Admin invited successfully"
else
  echo "❌ FAILED: Could not invite admin"
  echo "Response: $INVITE_ADMIN"
fi
echo ""

# Step 3: Super-admin invites a supervisor
echo "3. Super-admin invites a supervisor..."
INVITE_SUPER=$(curl -s -X POST "$API_URL/admins" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPER_TOKEN" \
  -d '{"email":"test-supervisor@test.com","role":"supervisor"}')

if echo "$INVITE_SUPER" | grep -q "Invite sent\|resent"; then
  echo "✅ PASSED: Supervisor invited successfully"
else
  echo "❌ FAILED: Could not invite supervisor"
  echo "Response: $INVITE_SUPER"
fi
echo ""

# Step 4: Try to invite another super-admin (should fail)
echo "4. Try to create another super-admin (should fail with 403)..."
TRY_SUPER=$(curl -s -X POST "$API_URL/admins" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPER_TOKEN" \
  -d '{"email":"fake-super@test.com","role":"super-admin"}')

if echo "$TRY_SUPER" | grep -q "Cannot create super-admin"; then
  echo "✅ PASSED: Blocked super-admin creation"
else
  echo "❌ FAILED: Should block super-admin creation"
  echo "Response: $TRY_SUPER"
fi
echo ""

# Step 5: Get super-admin user ID
echo "5. Get super-admin ID..."
ADMIN_LIST=$(curl -s -X GET "$API_URL/admins" \
  -H "Authorization: Bearer $SUPER_TOKEN")

SUPER_ID=$(echo $ADMIN_LIST | grep -o "\"id\":[0-9]*,\"email\":\"$SUPER_EMAIL\"" | grep -o "\"id\":[0-9]*" | grep -o "[0-9]*")

if [ -z "$SUPER_ID" ]; then
  echo "❌ FAILED: Could not get super-admin ID"
  exit 1
fi

echo "✅ Super-admin ID: $SUPER_ID"
echo ""

# Step 6: Try to delete super-admin (should fail)
echo "6. Try to delete super-admin (should fail with 403)..."
DELETE_SUPER=$(curl -s -X DELETE "$API_URL/admins/$SUPER_ID" \
  -H "Authorization: Bearer $SUPER_TOKEN")

if echo "$DELETE_SUPER" | grep -q "Cannot delete super-admin\|Cannot delete your own account"; then
  echo "✅ PASSED: Blocked super-admin deletion"
else
  echo "❌ FAILED: Should block super-admin deletion"
  echo "Response: $DELETE_SUPER"
fi
echo ""

# Step 7: Try to demote super-admin (should fail)
echo "7. Try to demote super-admin (should fail with 403)..."
DEMOTE_SUPER=$(curl -s -X PUT "$API_URL/admins/$SUPER_ID" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPER_TOKEN" \
  -d '{"role":"admin"}')

if echo "$DEMOTE_SUPER" | grep -q "Cannot modify super-admin\|Cannot edit your own account"; then
  echo "✅ PASSED: Blocked super-admin demotion"
else
  echo "❌ FAILED: Should block super-admin demotion"
  echo "Response: $DEMOTE_SUPER"
fi
echo ""

echo "========================================="
echo "MANUAL TESTS REQUIRED:"
echo "========================================="
echo ""
echo "1. Accept the admin invite at test-admin@test.com"
echo "   - Set password: TestAdmin123"
echo "   - Verify role is 'admin' in response"
echo ""
echo "2. Login as admin:"
echo "   curl -X POST $API_URL/auth/admin/login \\"
echo "     -H 'Content-Type: application/json' \\"
echo "     -d '{\"email\":\"test-admin@test.com\",\"password\":\"TestAdmin123\"}'"
echo ""
echo "3. As admin, try to:"
echo "   a) Delete super-admin (should fail with 403)"
echo "   b) Demote super-admin (should fail with 403)"
echo "   c) Invite another admin (should fail with 403)"
echo "   d) Invite a supervisor (should succeed)"
echo "   e) Delete yourself (should fail - cannot delete self)"
echo ""
echo "4. Accept the supervisor invite at test-supervisor@test.com"
echo "   - Set password: TestSuper123"
echo ""
echo "5. Login as supervisor and try to:"
echo "   a) Access /admins endpoint (should fail with 403)"
echo "   b) Invite anyone (should fail with 403)"
echo ""
echo "========================================="
echo "END OF AUTOMATED TESTS"
echo "========================================="
