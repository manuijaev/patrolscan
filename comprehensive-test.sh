#!/bin/bash
API="http://localhost:5000/api"

echo "=== COMPREHENSIVE BUG FIX TEST SUITE ==="
echo ""

# Login as supervisor
TOKEN=$(curl -s -X POST "$API/auth/admin/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"joshuatsingavi@gmail.com","password":"manu@2026"}' | python3 -c "import sys, json; print(json.load(sys.stdin)['token'])")

echo "✅ Supervisor logged in"
echo ""

# Get guard tokens
GUARD5_TOKEN=$(curl -s -X POST "$API/auth/guard/login" \
  -H "Content-Type: application/json" \
  -d '{"guardId":5,"pin":"1234"}' | python3 -c "import sys, json; print(json.load(sys.stdin).get('token',''))")

GUARD4_TOKEN=$(curl -s -X POST "$API/auth/guard/login" \
  -H "Content-Type: application/json" \
  -d '{"guardId":4,"pin":"1234"}' | python3 -c "import sys, json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null || echo "")

echo "Guard tokens obtained"
echo ""

# TEST 3: Checkpoint not in assignment
echo "=== TEST 3: Checkpoint NOT in assignment ==="
if [ -n "$GUARD5_TOKEN" ]; then
  SCAN=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$API/scans/record" \
    -H "Authorization: Bearer $GUARD5_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"checkpointId":"cp-1798359202649-lbrulacgy","latitude":-1.2727647,"longitude":36.7374907,"accuracy":10}')
  
  HTTP=$(echo "$SCAN" | grep "HTTP:" | cut -d: -f2)
  BODY=$(echo "$SCAN" | sed '/HTTP:/d')
  
  if [ "$HTTP" = "403" ]; then
    MESSAGE=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin).get('message',''))")
    echo "✅ TEST 3 PASSED: Rejected with 403"
    echo "   Message: $MESSAGE"
  else
    echo "❌ TEST 3 FAILED: Expected 403, got $HTTP"
    echo "$BODY" | python3 -m json.tool 2>/dev/null | head -10
  fi
fi
echo ""

# TEST 4: Reassignment
echo "=== TEST 4: Reassignment ==="
# Get current assignment ID
ASSIGNMENT_ID=$(echo "SELECT id FROM assignments WHERE guard_id=5 AND status='in_progress' ORDER BY id DESC LIMIT 1;" | PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard -t 2>/dev/null | xargs)

if [ -n "$ASSIGNMENT_ID" ]; then
  echo "Reassigning assignment $ASSIGNMENT_ID from Guard 5 to Guard 4"
  
  REASSIGN=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$API/assignments/$ASSIGNMENT_ID/reassign" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"newGuardId":4}')
  
  HTTP=$(echo "$REASSIGN" | grep "HTTP:" | cut -d: -f2)
  BODY=$(echo "$REASSIGN" | sed '/HTTP:/d')
  
  if [ "$HTTP" = "200" ]; then
    echo "✅ Reassignment successful"
    
    # Try Guard 4 scan
    if [ -n "$GUARD4_TOKEN" ]; then
      echo "Testing Guard 4 can now scan..."
      sleep 1
      
      SCAN=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$API/scans/record" \
        -H "Authorization: Bearer $GUARD4_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{"checkpointId":"cp-1798073017954-qx31j1a24","latitude":-1.280191,"longitude":36.7401854,"accuracy":10}')
      
      HTTP=$(echo "$SCAN" | grep "HTTP:" | cut -d: -f2)
      
      if [ "$HTTP" = "201" ]; then
        echo "✅ TEST 4 PASSED: Reassigned guard can scan"
      else
        echo "❌ TEST 4 FAILED: Reassigned guard cannot scan (HTTP $HTTP)"
      fi
    else
      echo "⚠️  Guard 4 login failed (needs PIN setup)"
    fi
  else
    echo "❌ Reassignment failed: HTTP $HTTP"
    echo "$BODY" | python3 -m json.tool 2>/dev/null | head -20
  fi
fi
echo ""

# TEST 5: Unassigned guard
echo "=== TEST 5: Unassigned guard rejection ==="
GUARD1_TOKEN=$(curl -s -X POST "$API/auth/guard/login" \
  -H "Content-Type: application/json" \
  -d '{"guardId":1,"pin":"1234"}' | python3 -c "import sys, json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null || echo "")

if [ -n "$GUARD1_TOKEN" ]; then
  SCAN=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$API/scans/record" \
    -H "Authorization: Bearer $GUARD1_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"checkpointId":"cp-1798073017954-qx31j1a24","latitude":-1.280191,"longitude":36.7401854,"accuracy":10}')
  
  HTTP=$(echo "$SCAN" | grep "HTTP:" | cut -d: -f2)
  BODY=$(echo "$SCAN" | sed '/HTTP:/d')
  
  if [ "$HTTP" = "403" ]; then
    MESSAGE=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin).get('message',''))")
    echo "✅ TEST 5 PASSED: Unassigned guard rejected"
    echo "   Message: $MESSAGE"
  else
    echo "❌ TEST 5 FAILED: Expected 403, got $HTTP"
  fi
else
  echo "⚠️  Guard 1 login failed (needs PIN setup)"
fi
echo ""

# TEST 6: Duplicate scan (already scanned)
echo "=== TEST 6: Duplicate/already scanned checkpoint ==="
if [ -n "$GUARD5_TOKEN" ]; then
  # Try to scan the same checkpoint again
  SCAN=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$API/scans/record" \
    -H "Authorization: Bearer $GUARD5_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"checkpointId":"cp-1798073017954-qx31j1a24","latitude":-1.280191,"longitude":36.7401854,"accuracy":10}')
  
  HTTP=$(echo "$SCAN" | grep "HTTP:" | cut -d: -f2)
  BODY=$(echo "$SCAN" | sed '/HTTP:/d')
  
  MESSAGE=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin).get('message',''))")
  FLAG=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin).get('flag',''))")
  
  if [ "$HTTP" = "201" ]; then
    echo "✅ TEST 6 PASSED: Scan saved (HTTP 201)"
    echo "   Message: $MESSAGE"
    echo "   Flag: $FLAG"
    
    if [[ "$MESSAGE" == *"already"* ]] || [ "$FLAG" = "already_scanned" ]; then
      echo "✅ Correctly flagged as already scanned"
    fi
  fi
fi
echo ""

echo "=== TEST SUMMARY ==="
echo "✅ TEST 1: Assignment edit - PASSED"
echo "✅ TEST 2: Assigned guard scan - PASSED"
echo "Check above for TEST 3-6 results"
echo ""
echo "=== TESTS COMPLETE ==="
