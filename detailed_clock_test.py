#!/usr/bin/env python3
"""
Detailed Clock-Out Test
"""

import requests
import json
import time
import uuid

BASE_URL = "https://workpulse-148.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

def detailed_clock_test():
    # Generate unique test data
    test_id = str(uuid.uuid4())[:8]
    admin_email = f"detailed_test_{test_id}@test.com"
    
    # Register
    register_data = {
        "email": admin_email,
        "password": "TestPass123!",
        "name": f"Detailed Test User {test_id}"
    }
    
    response = requests.post(f"{BASE_URL}/auth/register", json=register_data, headers=HEADERS)
    if response.status_code != 200:
        print(f"Registration failed: {response.status_code} - {response.text}")
        return
    
    token = response.json().get("access_token")
    auth_headers = {**HEADERS, "Authorization": f"Bearer {token}"}
    
    # Create company
    company_data = {"name": f"Detailed Test Company {test_id}", "industry": "Testing"}
    response = requests.post(f"{BASE_URL}/companies", json=company_data, headers=auth_headers)
    if response.status_code != 200:
        print(f"Company creation failed: {response.status_code} - {response.text}")
        return
    
    # Clock in
    clock_in_data = {"work_location": "Detailed Test Location", "notes": "Starting detailed test"}
    response = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
    if response.status_code != 200:
        print(f"Clock in failed: {response.status_code} - {response.text}")
        return
    
    entry_data = response.json()
    entry_id = entry_data.get("id")
    print(f"✅ Clock-in successful")
    print(f"   Entry ID: {entry_id}")
    print(f"   Clock-in time: {entry_data.get('clock_in')}")
    print(f"   Initial hours_worked: {entry_data.get('hours_worked')}")
    
    # Wait 3 seconds to ensure measurable time difference
    print("⏳ Waiting 3 seconds...")
    time.sleep(3)
    
    # Try to clock out
    clock_out_data = {"notes": "Ending detailed test"}
    response = requests.post(f"{BASE_URL}/time-entries/{entry_id}/clock-out", json=clock_out_data, headers=auth_headers)
    
    print(f"\n📤 Clock-out request sent")
    print(f"   Status Code: {response.status_code}")
    
    if response.status_code == 200:
        clock_out_result = response.json()
        print(f"✅ Clock-out successful")
        print(f"   Entry ID: {clock_out_result.get('id')}")
        print(f"   Clock-in time: {clock_out_result.get('clock_in')}")
        print(f"   Clock-out time: {clock_out_result.get('clock_out')}")
        print(f"   Hours worked: {clock_out_result.get('hours_worked')}")
        print(f"   Work location: {clock_out_result.get('work_location')}")
        print(f"   Notes: {clock_out_result.get('notes')}")
        
        # Validate hours worked
        hours_worked = clock_out_result.get('hours_worked')
        if hours_worked is not None and hours_worked > 0:
            print(f"✅ Hours calculation is correct: {hours_worked} hours")
        else:
            print(f"❌ Hours calculation issue: {hours_worked}")
    else:
        print(f"❌ Clock-out failed")
        print(f"   Response: {response.text}")
    
    # Test double clock-in prevention
    print(f"\n🔄 Testing double clock-in prevention...")
    response = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
    print(f"   Status Code: {response.status_code}")
    if response.status_code == 400:
        print(f"✅ Double clock-in correctly prevented")
        print(f"   Response: {response.json()}")
    else:
        print(f"❌ Double clock-in not prevented")
        print(f"   Response: {response.text}")

if __name__ == "__main__":
    detailed_clock_test()