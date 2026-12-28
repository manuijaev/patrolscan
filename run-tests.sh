#!/bin/bash
API="http://localhost:5000/api"

echo "=== LOGGING IN ==="
TOKEN=$(curl -s -X POST "$API/auth/admin/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"joshuatsingavi@gmail.com","password":"manu@2026"}' | python3 -c "import sys, json; print(json.load(sys.stdin)['token'])")
echo "Token obtained"
echo ""

echo "=== TEST 1: CREATE ASSIGNMENT ==="
NOW=$(date -u +"%Y-%m-%dT06:00")
END=$(date -u -d "+1 day" +"%Y-%m-%dT18:00")

CREATE=$(curl -s -X POST "$API/assignments" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"guardId\":5,\"checkpointIds\":[\"cp-1798073017954-qx31j1a24\",\"cp-1798346618595-9hmgaityo\"],\"startsAt\":\"$NOW\",\"endsAt\":\"$END\",\"notes\":\"Test assignment\"}")

echo "$CREATE" | python3 -m json.tool
ASSIGNMENT_ID=$(echo "$CREATE" | python3 -c "import sys, json; print(json.load(sys.stdin).get('assignment',{}).get('id',''))")
echo ""
echo "Assignment ID: $ASSIGNMENT_ID"
echo ""

if [ -z "$ASSIGNMENT_ID" ]; then
  echo "Failed to create assignment"
  exit 1
fi

echo "=== TEST 2: EDIT ASSIGNMENT (BUG 1) ==="
echo "Before edit:"
echo "SELECT id, guard_id, notes, ends_at FROM assignments WHERE id=$ASSIGNMENT_ID;" | PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard -t
echo ""

NEW_END=$(date -u -d "+1 day" +"%Y-%m-%dT20:00")
EDIT=$(curl -s -w "\nHTTP:%{http_code}" -X PATCH "$API/assignments/$ASSIGNMENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"endsAt\":\"$NEW_END\",\"notes\":\"EDITED - Extended shift\"}")

HTTP=$(echo "$EDIT" | grep "HTTP:" | cut -d: -f2)
BODY=$(echo "$EDIT" | sed '/HTTP:/d')

echo "HTTP Status: $HTTP"
echo "Response:"
echo "$BODY" | python3 -m json.tool
echo ""

echo "After edit:"
echo "SELECT id, guard_id, notes, ends_at FROM assignments WHERE id=$ASSIGNMENT_ID;" | PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard -t
echo ""

if [ "$HTTP" = "200" ]; then
  echo "✅ TEST 1 (Edit): HTTP 200 received"
else
  echo "❌ TEST 1 (Edit): Failed with HTTP $HTTP"
fi

echo ""
echo "=== TEST 3: GUARD SCANS (BUG 2) ==="
GUARD_TOKEN=$(curl -s -X POST "$API/auth/guard/login" \
  -H "Content-Type: application/json" \
  -d '{"guardId":5,"pin":"1234"}' | python3 -c "import sys, json; print(json.load(sys.stdin).get('token',''))")

if [ -z "$GUARD_TOKEN" ]; then
  echo "Failed to login as guard"
  exit 1
fi

echo "Guard logged in"
SCAN=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$API/scans" \
  -H "Authorization: Bearer $GUARD_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"checkpointId":"cp-1798073017954-qx31j1a24","latitude":-1.280191,"longitude":36.7401854,"accuracy":10}')

HTTP=$(echo "$SCAN" | grep "HTTP:" | cut -d: -f2)
BODY=$(echo "$SCAN" | sed '/HTTP:/d')

echo "HTTP Status: $HTTP"
echo "Response:"
echo "$BODY" | python3 -m json.tool | head -30
echo ""

if [ "$HTTP" = "201" ]; then
  echo "✅ TEST 2 (Scan): Guard scanned successfully"
else
  echo "❌ TEST 2 (Scan): Failed with HTTP $HTTP"
fi

echo ""
echo "=== TESTS COMPLETE ==="
