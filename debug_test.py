#!/usr/bin/env python3
"""
Debug test to verify the ObjectId issue
"""

import requests
import json

BASE_URL = "https://workpulse-148.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

# Test with a simple registration and clock-in
def debug_test():
    # Register
    register_data = {
        "email": "debug_test@test.com",
        "password": "TestPass123!",
        "name": "Debug Test User"
    }
    
    response = requests.post(f"{BASE_URL}/auth/register", json=register_data, headers=HEADERS)
    if response.status_code != 200:
        print(f"Registration failed: {response.status_code} - {response.text}")
        return
    
    token = response.json().get("access_token")
    auth_headers = {**HEADERS, "Authorization": f"Bearer {token}"}
    
    # Create company
    company_data = {"name": "Debug Test Company", "industry": "Testing"}
    response = requests.post(f"{BASE_URL}/companies", json=company_data, headers=auth_headers)
    if response.status_code != 200:
        print(f"Company creation failed: {response.status_code} - {response.text}")
        return
    
    # Clock in
    clock_in_data = {"work_location": "Debug Location"}
    response = requests.post(f"{BASE_URL}/time-entries/clock-in", json=clock_in_data, headers=auth_headers)
    if response.status_code != 200:
        print(f"Clock in failed: {response.status_code} - {response.text}")
        return
    
    entry_data = response.json()
    entry_id = entry_data.get("id")
    print(f"Clock-in successful. Entry ID: {entry_id}")
    print(f"Entry ID length: {len(entry_id)}")
    print(f"Entry ID type: {type(entry_id)}")
    
    # Try to clock out
    clock_out_data = {"notes": "Debug clock out"}
    response = requests.post(f"{BASE_URL}/time-entries/{entry_id}/clock-out", json=clock_out_data, headers=auth_headers)
    print(f"Clock out response: {response.status_code}")
    if response.status_code != 200:
        print(f"Clock out failed: {response.text}")
    else:
        print("Clock out successful!")
        print(f"Response: {response.json()}")

if __name__ == "__main__":
    debug_test()