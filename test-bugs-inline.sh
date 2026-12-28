#!/bin/bash
set -e

API="http://localhost:5000/api"
SUPERVISOR_EMAIL="joshuatsingavi@gmail.com"
SUPERVISOR_PASS="manu@2026"

echo "=== BUG FIX TEST SUITE ==="
echo ""

# Login
echo "→ Login as supervisor..."
TOKEN=$(curl -s -X POST "$API/auth/admin/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$SUPERVISOR_EMAIL\",\"password\":\"$SUPERVISOR_PASS\"}" | python3 -c "import sys, json; print(json.load(sys.stdin)['token'])")

echo "✅ Logged in"
echo ""

# Get guards and checkpoints
GUARDS=$(curl -s -X GET "$API/guards" -H "Authorization: Bearer $TOKEN")
GUARD1=$(echo "$GUARDS" | python3 -c "import sys, json; g=json.load(sys.stdin)['guards']; print(g[0]['id'] if len(g)>0 else '')")
GUARD2=$(echo "$GUARDS" | python3 -c "import sys, json; g=json.load(sys.stdin)['guards']; print(g[1]['id'] if len(g)>1 else g[0]['id'])")

CHECKPOINTS=$(curl -s -X GET "$API/checkpoints" -H "Authorization: Bearer $TOKEN")
CP1=$(echo "$CHECKPOINTS" | python3 -c "import sys, json; c=json.load(sys.stdin); print(c[0]['id'] if len(c)>0 else '')")
CP2=$(echo "$CHECKPOINTS" | python3 -c "import sys, json; c=json.load(sys.stdin); print(c[1]['id'] if len(c)>1 else c[0]['id'])")
CP_LAT=$(echo "$CHECKPOINTS" | python3 -c "import sys, json; c=json.load(sys.stdin); print(c[0]['latitude'] if len(c)>0 else '')")
CP_LON=$(echo "$CHECKPOINTS" | python3 -c "import sys, json; c=json.load(sys.stdin); print(c[0]['longitude'] if len(c)>0 else '')")

echo "Using Guard IDs: $GUARD1, $GUARD2"
echo "Using Checkpoint IDs: $CP1, $CP2"
echo ""

# TEST 1: Create Assignment
echo "=== TEST 1: Create Assignment ==="
NOW=$(date -u +"%Y-%m-%dT%H:%M")
END=$(date -u -d "+8 hours" +"%Y-%m-%dT%H:%M")

CREATE_RESP=$(curl -s -X POST "$API/assignments" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"guardId\":$GUARD1,\"checkpointIds\":[\"$CP1\",\"$CP2\"],\"startsAt\":\"$NOW\",\"endsAt\":\"$END\"}")

ASSIGNMENT_ID=$(echo "$CREATE_RESP" | python3 -c "import sys, json; print(json.load(sys.stdin).get('assignment',{}).get('id',''))")

if [ -n "$ASSIGNMENT_ID" ]; then
  echo "✅ Assignment created: ID $ASSIGNMENT_ID"
else
  echo "❌ Failed to create assignment"
  echo "$CREATE_RESP"
  exit 1
fi
echo ""

# TEST 2: Edit Assignment (BUG 1)
echo "=== TEST 2: Edit Assignment (BUG 1) ==="
NEW_END=$(date -u -d "+10 hours" +"%Y-%m-%dT%H:%M")

EDIT_RESP=$(curl -s -w "\nHTTP_CODE:%{http_code}" -X PATCH "$API/assignments/$ASSIGNMENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"endsAt\":\"$NEW_END\",\"notes\":\"Extended shift - test\"}")

HTTP_CODE=$(echo "$EDIT_RESP" | grep "HTTP_CODE:" | cut -d: -f2)
BODY=$(echo "$EDIT_RESP" | sed '/HTTP_CODE:/d')

if [ "$HTTP_CODE" = "200" ]; then
  echo "✅ Edit returned 200"
  echo "$BODY" | python3 -m json.tool | head -20
  
  # Verify in database
  DB_NOTES=$(echo "SELECT notes FROM assignments WHERE id=$ASSIGNMENT_ID;" | PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard -t 2>/dev/null | xargs)
  if [[ "$DB_NOTES" == *"Extended shift"* ]]; then
    echo "✅ BUG 1: Notes persisted in database"
  else
    echo "❌ BUG 1: Notes NOT in database (got: '$DB_NOTES')"
  fi
else
  echo "❌ Edit failed with HTTP $HTTP_CODE"
  echo "$BODY"
fi
echo ""

# TEST 3: Guard Login
echo "=== TEST 3: Guard Login ==="
GUARD_TOKEN=$(curl -s -X POST "$API/auth/guard/login" \
  -H "Content-Type: application/json" \
  -d "{\"guardId\":$GUARD1,\"pin\":\"1234\"}" | python3 -c "import sys, json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null || echo "")

if [ -n "$GUARD_TOKEN" ]; then
  echo "✅ Guard logged in"
else
  echo "⚠️  Guard login failed (may need PIN setup)"
fi
echo ""

# TEST 4: Scan Authorization (BUG 2)
if [ -n "$GUARD_TOKEN" ]; then
  echo "=== TEST 4: Scan Authorization (BUG 2) ==="
  
  SCAN_RESP=$(curl -s -w "\nHTTP_CODE:%{http_code}" -X POST "$API/scans" \
    -H "Authorization: Bearer $GUARD_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"checkpointId\":\"$CP1\",\"latitude\":$CP_LAT,\"longitude\":$CP_LON,\"accuracy\":10}")
  
  HTTP_CODE=$(echo "$SCAN_RESP" | grep "HTTP_CODE:" | cut -d: -f2)
  BODY=$(echo "$SCAN_RESP" | sed '/HTTP_CODE:/d')
  
  if [ "$HTTP_CODE" = "201" ]; then
    echo "✅ BUG 2: Assigned guard scanned successfully"
    MESSAGE=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin).get('message',''))")
    echo "   Message: $MESSAGE"
  else
    echo "❌ BUG 2: Scan failed with HTTP $HTTP_CODE"
    echo "$BODY" | python3 -m json.tool 2>/dev/null || echo "$BODY"
  fi
fi

echo ""
echo "=== TEST COMPLETE ==="
