#!/bin/bash

# Test script for BUG 1: Assignment Edit
# Tests supervisor editing an assignment through the API

set -e

API_URL="http://localhost:5000"
SUPERVISOR_EMAIL="supervisor@example.com"
SUPERVISOR_PASSWORD="password123"

echo "=== ASSIGNMENT EDIT TEST ==="
echo ""

# Step 1: Login as supervisor
echo "Step 1: Login as supervisor..."
LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$SUPERVISOR_EMAIL\",\"password\":\"$SUPERVISOR_PASSWORD\"}")

TOKEN=$(echo "$LOGIN_RESPONSE" | jq -r '.token')

if [ "$TOKEN" == "null" ] || [ -z "$TOKEN" ]; then
  echo "❌ Login failed"
  echo "Response: $LOGIN_RESPONSE"
  exit 1
fi

echo "✅ Login successful"
echo "Token: ${TOKEN:0:20}..."
echo ""

# Step 2: Get guards
echo "Step 2: Get guards..."
GUARDS_RESPONSE=$(curl -s -X GET "$API_URL/guards" \
  -H "Authorization: Bearer $TOKEN")

GUARD_ID=$(echo "$GUARDS_RESPONSE" | jq -r '.guards[0].id')
GUARD_NAME=$(echo "$GUARDS_RESPONSE" | jq -r '.guards[0].name')

echo "✅ Using Guard: $GUARD_NAME (ID: $GUARD_ID)"
echo ""

# Step 3: Get checkpoints
echo "Step 3: Get checkpoints..."
CHECKPOINTS_RESPONSE=$(curl -s -X GET "$API_URL/checkpoints" \
  -H "Authorization: Bearer $TOKEN")

CHECKPOINT_1=$(echo "$CHECKPOINTS_RESPONSE" | jq -r '.[0].id')
CHECKPOINT_2=$(echo "$CHECKPOINTS_RESPONSE" | jq -r '.[1].id')

echo "✅ Using Checkpoints: $CHECKPOINT_1, $CHECKPOINT_2"
echo ""

# Step 4: Create assignment
echo "Step 4: Create assignment..."
TOMORROW=$(date -u -d "+1 day" +"%Y-%m-%dT06:00")
TOMORROW_END=$(date -u -d "+1 day" +"%Y-%m-%dT18:00")

CREATE_RESPONSE=$(curl -s -X POST "$API_URL/assignments" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"guardId\": $GUARD_ID,
    \"checkpointIds\": [\"$CHECKPOINT_1\", \"$CHECKPOINT_2\"],
    \"startsAt\": \"$TOMORROW\",
    \"endsAt\": \"$TOMORROW_END\",
    \"notes\": \"Original assignment\"
  }")

ASSIGNMENT_ID=$(echo "$CREATE_RESPONSE" | jq -r '.assignment.id')

if [ "$ASSIGNMENT_ID" == "null" ] || [ -z "$ASSIGNMENT_ID" ]; then
  echo "❌ Failed to create assignment"
  echo "Response: $CREATE_RESPONSE"
  exit 1
fi

echo "✅ Assignment created: ID $ASSIGNMENT_ID"
echo ""

# Step 5: Query database BEFORE edit
echo "Step 5: Query database BEFORE edit..."
echo "SELECT id, guard_id, starts_at, ends_at, notes FROM assignments WHERE id = $ASSIGNMENT_ID;" | \
  PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard -t

echo ""

# Step 6: Edit assignment
echo "Step 6: Edit assignment..."
NEW_END_TIME=$(date -u -d "+1 day" +"%Y-%m-%dT20:00")

echo "Sending PATCH request..."
echo "URL: $API_URL/assignments/$ASSIGNMENT_ID"
echo "Body: {\"endsAt\": \"$NEW_END_TIME\", \"notes\": \"Extended shift\"}"
echo ""

EDIT_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X PATCH "$API_URL/assignments/$ASSIGNMENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"endsAt\": \"$NEW_END_TIME\",
    \"notes\": \"Extended shift\"
  }")

HTTP_STATUS=$(echo "$EDIT_RESPONSE" | grep "HTTP_STATUS:" | cut -d: -f2)
RESPONSE_BODY=$(echo "$EDIT_RESPONSE" | sed '/HTTP_STATUS:/d')

echo "HTTP Status: $HTTP_STATUS"
echo "Response Body:"
echo "$RESPONSE_BODY" | jq '.'
echo ""

if [ "$HTTP_STATUS" != "200" ]; then
  echo "❌ Edit request failed with status $HTTP_STATUS"
  exit 1
fi

echo "✅ Edit request returned 200"
echo ""

# Step 7: Query database AFTER edit
echo "Step 7: Query database AFTER edit..."
echo "SELECT id, guard_id, starts_at, ends_at, notes FROM assignments WHERE id = $ASSIGNMENT_ID;" | \
  PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard -t

echo ""

# Step 8: Verify via API
echo "Step 8: Verify via API (fetch assignment)..."
VERIFY_RESPONSE=$(curl -s -X GET "$API_URL/assignments?guardId=$GUARD_ID" \
  -H "Authorization: Bearer $TOKEN")

ASSIGNMENT_NOTES=$(echo "$VERIFY_RESPONSE" | jq -r ".assignments[] | select(.id == $ASSIGNMENT_ID) | .notes")
ASSIGNMENT_ENDS=$(echo "$VERIFY_RESPONSE" | jq -r ".assignments[] | select(.id == $ASSIGNMENT_ID) | .endsAt")

echo "Notes from API: $ASSIGNMENT_NOTES"
echo "EndsAt from API: $ASSIGNMENT_ENDS"
echo ""

if [ "$ASSIGNMENT_NOTES" == "Extended shift" ]; then
  echo "✅ Notes updated successfully in API"
else
  echo "❌ Notes NOT updated in API (expected 'Extended shift', got '$ASSIGNMENT_NOTES')"
fi

if [[ "$ASSIGNMENT_ENDS" == *"20:00"* ]]; then
  echo "✅ End time updated successfully in API"
else
  echo "❌ End time NOT updated in API (expected 20:00, got '$ASSIGNMENT_ENDS')"
fi

echo ""
echo "=== TEST COMPLETE ==="
