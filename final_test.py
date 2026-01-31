#!/usr/bin/env python3
"""
Final comprehensive test to identify all issues
"""

import requests
import json
import time
import uuid
from datetime import datetime

BASE_URL = "https://workpulse-148.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

def final_comprehensive_test():
    # Generate unique test data
    test_id = str(uuid.uuid4())[:8]
    admin_email = f"final_test_{test_id}@test.com"
    
    print("🔍 COMPREHENSIVE CLOCK-IN/CLOCK-OUT ANALYSIS")
    print("=" * 50)
    
    # Register and setup
    register_data = {
        "email": admin_email,
        "password": "TestPass123!",
        "name": f"Final Test User {test_id}"
    }
    
    response = requests.post(f"{BASE_URL}/auth/register", json=register_data, headers=HEADERS)
    token = response.json().get("access_token")
    auth_headers = {**HEADERS, "Authorization": f"Bearer {token}"}
    
    # Create company
    company_data = {"name": f"Final Test Company {test_id}", "industry": "Testing"}
    requests.post(f"{BASE_URL}/companies", json=company_data, headers=auth_headers)
    
    # Test 1: Basic Clock-In/Clock-Out with longer wait
    print("\n1️⃣ Testing Clock-In/Clock-Out with 5-second wait")
    
    clock_in_data = {"work_location": "Test Location", "notes": "Starting work"}
    start_time = datetime.utcnow()
    response = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
    
    if response.status_code == 200:
        entry_data = response.json()
        entry_id = entry_data.get("id")
        print(f"   ✅ Clock-in successful: {entry_id}")
        
        # Wait 5 seconds
        print("   ⏳ Waiting 5 seconds...")
        time.sleep(5)
        
        # Clock out
        clock_out_data = {"notes": "Ending work"}
        end_time = datetime.utcnow()
        response = requests.post(f"{BASE_URL}/time-entries/{entry_id}/clock-out", json=clock_out_data, headers=auth_headers)
        
        if response.status_code == 200:
            result = response.json()
            hours_worked = result.get('hours_worked')
            expected_hours = (end_time - start_time).total_seconds() / 3600
            
            print(f"   ✅ Clock-out successful")
            print(f"   📊 Hours worked: {hours_worked}")
            print(f"   📊 Expected hours: {expected_hours:.4f}")
            
            if hours_worked and hours_worked > 0:
                print(f"   ✅ Hours calculation working")
            else:
                print(f"   ❌ Hours calculation failed")
        else:
            print(f"   ❌ Clock-out failed: {response.status_code} - {response.text}")
    else:
        print(f"   ❌ Clock-in failed: {response.status_code} - {response.text}")
    
    # Test 2: Double Clock-In Prevention
    print("\n2️⃣ Testing Double Clock-In Prevention")
    
    # First clock-in
    response1 = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
    if response1.status_code == 200:
        entry_id = response1.json().get("id")
        print(f"   ✅ First clock-in successful: {entry_id}")
        
        # Try second clock-in (should fail)
        response2 = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
        if response2.status_code == 400:
            print(f"   ✅ Double clock-in correctly prevented")
        else:
            print(f"   ❌ Double clock-in NOT prevented: {response2.status_code}")
            print(f"       Response: {response2.json()}")
        
        # Clean up - clock out
        requests.post(f"{BASE_URL}/time-entries/{entry_id}/clock-out", json={}, headers=auth_headers)
    else:
        print(f"   ❌ First clock-in failed: {response1.status_code}")
    
    # Test 3: Get Active Entry
    print("\n3️⃣ Testing Get Active Entry")
    
    # Clock in
    response = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
    if response.status_code == 200:
        entry_id = response.json().get("id")
        
        # Get active entry
        response = requests.get(f"{BASE_URL}/time-entries/my-active", headers=auth_headers)
        if response.status_code == 200:
            active_entry = response.json()
            if active_entry and active_entry.get("id") == entry_id:
                print(f"   ✅ Get active entry working correctly")
            else:
                print(f"   ❌ Active entry mismatch or not found")
                print(f"       Expected: {entry_id}")
                print(f"       Got: {active_entry.get('id') if active_entry else 'None'}")
        else:
            print(f"   ❌ Get active entry failed: {response.status_code}")
        
        # Clean up
        requests.post(f"{BASE_URL}/time-entries/{entry_id}/clock-out", json={}, headers=auth_headers)
    
    # Test 4: Manual Time Entry (Admin Feature)
    print("\n4️⃣ Testing Manual Time Entry")
    
    user_id = token  # This will be wrong, but let's see the error
    # Get actual user ID
    response = requests.get(f"{BASE_URL}/auth/me", headers=auth_headers)
    if response.status_code == 200:
        user_id = response.json().get("id")
    
    manual_entry_data = {
        "user_id": user_id,
        "clock_in": "2026-01-31T10:00:00Z",
        "clock_out": "2026-01-31T18:00:00Z",
        "work_location": "Manual Entry Location",
        "notes": "Manual entry test"
    }
    
    response = requests.post(f"{BASE_URL}/time-entries/manual", json=manual_entry_data, headers=auth_headers)
    if response.status_code == 200:
        result = response.json()
        hours_worked = result.get('hours_worked')
        print(f"   ✅ Manual entry created successfully")
        print(f"   📊 Hours worked: {hours_worked} (should be 8.0)")
        
        if hours_worked == 8.0:
            print(f"   ✅ Manual entry hours calculation correct")
        else:
            print(f"   ❌ Manual entry hours calculation incorrect")
    else:
        print(f"   ❌ Manual entry failed: {response.status_code} - {response.text}")

if __name__ == "__main__":
    final_comprehensive_test()