#!/bin/bash

# Test script for BUG 2: Scan Authorization
# Tests all 4 authorization rules and edge cases

set -e

API_URL="http://localhost:5000"
SUPERVISOR_EMAIL="supervisor@example.com"
SUPERVISOR_PASSWORD="password123"

echo "=== SCAN AUTHORIZATION TEST ==="
echo ""

# Login as supervisor
echo "Login as supervisor..."
SUPERVISOR_TOKEN=$(curl -s -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$SUPERVISOR_EMAIL\",\"password\":\"$SUPERVISOR_PASSWORD\"}" | jq -r '.token')

echo "✅ Supervisor logged in"
echo ""

# Get guards
GUARDS=$(curl -s -X GET "$API_URL/guards" -H "Authorization: Bearer $SUPERVISOR_TOKEN")
GUARD1_ID=$(echo "$GUARDS" | jq -r '.guards[0].id')
GUARD2_ID=$(echo "$GUARDS" | jq -r '.guards[1].id')
GUARD3_ID=$(echo "$GUARDS" | jq -r '.guards[2].id // .guards[0].id')

echo "Guards: $GUARD1_ID, $GUARD2_ID, $GUARD3_ID"

# Get checkpoints
CHECKPOINTS=$(curl -s -X GET "$API_URL/checkpoints" -H "Authorization: Bearer $SUPERVISOR_TOKEN")
CP1=$(echo "$CHECKPOINTS" | jq -r '.[0].id')
CP2=$(echo "$CHECKPOINTS" | jq -r '.[1].id')
CP3=$(echo "$CHECKPOINTS" | jq -r '.[2].id // .[0].id')

echo "Checkpoints: $CP1, $CP2, $CP3"
echo ""

# Login as guards
echo "Login as guards..."
GUARD1_TOKEN=$(curl -s -X POST "$API_URL/auth/login-guard" \
  -H "Content-Type: application/json" \
  -d "{\"guardId\":$GUARD1_ID,\"pin\":\"1234\"}" | jq -r '.token')

GUARD2_TOKEN=$(curl -s -X POST "$API_URL/auth/login-guard" \
  -H "Content-Type: application/json" \
  -d "{\"guardId\":$GUARD2_ID,\"pin\":\"1234\"}" | jq -r '.token')

GUARD3_TOKEN=$(curl -s -X POST "$API_URL/auth/login-guard" \
  -H "Content-Type: application/json" \
  -d "{\"guardId\":$GUARD3_ID,\"pin\":\"1234\"}" | jq -r '.token')

echo "✅ Guards logged in"
echo ""

# Test 1: Assigned guard scans successfully
echo "=== TEST 1: Assigned guard scans successfully ==="
NOW=$(date -u +"%Y-%m-%dT%H:%M:%S")
END=$(date -u -d "+8 hours" +"%Y-%m-%dT%H:%M:%S")

CREATE_ASSIGNMENT=$(curl -s -X POST "$API_URL/assignments" \
  -H "Authorization: Bearer $SUPERVISOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"guardId\": $GUARD1_ID,
    \"checkpointIds\": [\"$CP1\", \"$CP2\"],
    \"startsAt\": \"$NOW\",
    \"endsAt\": \"$END\"
  }")

ASSIGNMENT_ID=$(echo "$CREATE_ASSIGNMENT" | jq -r '.assignment.id')
echo "Created assignment $ASSIGNMENT_ID for Guard $GUARD1_ID"

# Get checkpoint location
CP1_DATA=$(echo "$CHECKPOINTS" | jq ".[] | select(.id == \"$CP1\")")
LAT=$(echo "$CP1_DATA" | jq -r '.latitude')
LON=$(echo "$CP1_DATA" | jq -r '.longitude')

SCAN_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "$API_URL/scans" \
  -H "Authorization: Bearer $GUARD1_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"checkpointId\": \"$CP1\",
    \"latitude\": $LAT,
    \"longitude\": $LON,
    \"accuracy\": 10
  }")

HTTP_STATUS=$(echo "$SCAN_RESPONSE" | grep "HTTP_STATUS:" | cut -d: -f2)
SCAN_BODY=$(echo "$SCAN_RESPONSE" | sed '/HTTP_STATUS:/d')

if [ "$HTTP_STATUS" == "201" ]; then
  echo "✅ TEST 1 PASSED: Assigned guard scanned successfully"
  echo "   Response: $(echo "$SCAN_BODY" | jq -r '.message')"
else
  echo "❌ TEST 1 FAILED: Expected 201, got $HTTP_STATUS"
  echo "   Response: $SCAN_BODY"
fi
echo ""

# Test 2: Checkpoint not in guard's assignment
echo "=== TEST 2: Checkpoint not in guard's assignment ==="
CP3_DATA=$(echo "$CHECKPOINTS" | jq ".[] | select(.id == \"$CP3\")")
LAT3=$(echo "$CP3_DATA" | jq -r '.latitude')
LON3=$(echo "$CP3_DATA" | jq -r '.longitude')

SCAN_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "$API_URL/scans" \
  -H "Authorization: Bearer $GUARD1_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"checkpointId\": \"$CP3\",
    \"latitude\": $LAT3,
    \"longitude\": $LON3,
    \"accuracy\": 10
  }")

HTTP_STATUS=$(echo "$SCAN_RESPONSE" | grep "HTTP_STATUS:" | cut -d: -f2)
SCAN_BODY=$(echo "$SCAN_RESPONSE" | sed '/HTTP_STATUS:/d')

if [ "$HTTP_STATUS" == "403" ]; then
  MESSAGE=$(echo "$SCAN_BODY" | jq -r '.message')
  echo "✅ TEST 2 PASSED: Rejected with 403"
  echo "   Message: $MESSAGE"
else
  echo "❌ TEST 2 FAILED: Expected 403, got $HTTP_STATUS"
  echo "   Response: $SCAN_BODY"
fi
echo ""

# Test 3: Reassign and new guard scans successfully
echo "=== TEST 3: Reassign and new guard scans successfully ==="
REASSIGN_RESPONSE=$(curl -s -X POST "$API_URL/assignments/$ASSIGNMENT_ID/reassign" \
  -H "Authorization: Bearer $SUPERVISOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"newGuardId\": $GUARD2_ID}")

echo "Reassigned to Guard $GUARD2_ID"

SCAN_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "$API_URL/scans" \
  -H "Authorization: Bearer $GUARD2_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"checkpointId\": \"$CP2\",
    \"latitude\": $LAT,
    \"longitude\": $LON,
    \"accuracy\": 10
  }")

HTTP_STATUS=$(echo "$SCAN_RESPONSE" | grep "HTTP_STATUS:" | cut -d: -f2)
SCAN_BODY=$(echo "$SCAN_RESPONSE" | sed '/HTTP_STATUS:/d')

if [ "$HTTP_STATUS" == "201" ]; then
  echo "✅ TEST 3 PASSED: Reassigned guard scanned successfully"
  echo "   Response: $(echo "$SCAN_BODY" | jq -r '.message')"
else
  echo "❌ TEST 3 FAILED: Expected 201, got $HTTP_STATUS"
  echo "   Response: $SCAN_BODY"
fi
echo ""

# Test 4: Unassigned guard is rejected
echo "=== TEST 4: Unassigned guard is rejected ==="
SCAN_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "$API_URL/scans" \
  -H "Authorization: Bearer $GUARD3_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"checkpointId\": \"$CP1\",
    \"latitude\": $LAT,
    \"longitude\": $LON,
    \"accuracy\": 10
  }")

HTTP_STATUS=$(echo "$SCAN_RESPONSE" | grep "HTTP_STATUS:" | cut -d: -f2)
SCAN_BODY=$(echo "$SCAN_RESPONSE" | sed '/HTTP_STATUS:/d')

if [ "$HTTP_STATUS" == "403" ]; then
  MESSAGE=$(echo "$SCAN_BODY" | jq -r '.message')
  echo "✅ TEST 4 PASSED: Unassigned guard rejected with 403"
  echo "   Message: $MESSAGE"
else
  echo "❌ TEST 4 FAILED: Expected 403, got $HTTP_STATUS"
  echo "   Response: $SCAN_BODY"
fi
echo ""

echo "=== TEST COMPLETE ==="
