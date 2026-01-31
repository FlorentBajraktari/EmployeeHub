#!/usr/bin/env python3
"""
Backend API Testing for Employee Management App
Testing Clock-In/Clock-Out and Time Entry Management APIs
"""

import requests
import json
from datetime import datetime, timedelta
import uuid
import time

# Configuration
BASE_URL = "https://workpulse-148.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

class TestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.errors = []
    
    def log_success(self, test_name):
        print(f"✅ {test_name}")
        self.passed += 1
    
    def log_failure(self, test_name, error):
        print(f"❌ {test_name}: {error}")
        self.failed += 1
        self.errors.append(f"{test_name}: {error}")
    
    def summary(self):
        total = self.passed + self.failed
        print(f"\n=== TEST SUMMARY ===")
        print(f"Total Tests: {total}")
        print(f"Passed: {self.passed}")
        print(f"Failed: {self.failed}")
        if self.errors:
            print(f"\nFailed Tests:")
            for error in self.errors:
                print(f"  - {error}")

def make_request(method, endpoint, data=None, headers=None, auth_token=None):
    """Make HTTP request with proper error handling"""
    url = f"{BASE_URL}{endpoint}"
    request_headers = HEADERS.copy()
    if headers:
        request_headers.update(headers)
    if auth_token:
        request_headers["Authorization"] = f"Bearer {auth_token}"
    
    try:
        if method == "GET":
            response = requests.get(url, headers=request_headers, timeout=30)
        elif method == "POST":
            response = requests.post(url, json=data, headers=request_headers, timeout=30)
        elif method == "PUT":
            response = requests.put(url, json=data, headers=request_headers, timeout=30)
        elif method == "DELETE":
            response = requests.delete(url, headers=request_headers, timeout=30)
        
        return response
    except requests.exceptions.RequestException as e:
        print(f"Request failed: {e}")
        return None

def test_authentication():
    """Test 1: Authentication Flow"""
    results = TestResults()
    
    # Generate unique test data
    test_id = str(uuid.uuid4())[:8]
    admin_email = f"admin_{test_id}@mgbmaler.com"
    admin_password = "SecurePass123!"
    admin_name = f"Test Admin {test_id}"
    company_name = f"MGB Maler Test Co {test_id}"
    
    print("\n=== AUTHENTICATION TESTS ===")
    
    # Test 1.1: Register Admin User
    register_data = {
        "email": admin_email,
        "password": admin_password,
        "name": admin_name
    }
    
    response = make_request("POST", "/auth/register", register_data)
    if response and response.status_code == 200:
        register_result = response.json()
        admin_token = register_result.get("access_token")
        admin_user_id = register_result.get("user", {}).get("id")
        results.log_success("Admin Registration")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Admin Registration", error_msg)
        return results, None, None, None
    
    # Test 1.2: Create Company
    company_data = {
        "name": company_name,
        "industry": "Construction"
    }
    
    response = make_request("POST", "/companies", company_data, auth_token=admin_token)
    if response and response.status_code == 200:
        company_result = response.json()
        company_id = company_result.get("id")
        results.log_success("Company Creation")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Company Creation", error_msg)
        return results, None, None, None
    
    # Test 1.3: Login Test
    login_data = {
        "email": admin_email,
        "password": admin_password
    }
    
    response = make_request("POST", "/auth/login", login_data)
    if response and response.status_code == 200:
        login_result = response.json()
        login_token = login_result.get("access_token")
        results.log_success("Admin Login")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Admin Login", error_msg)
        return results, None, None, None
    
    return results, admin_token, admin_user_id, company_id

def test_clock_in_clock_out(admin_token, admin_user_id):
    """Test 2: Clock-In/Clock-Out Flow (Most Important)"""
    results = TestResults()
    
    print("\n=== CLOCK-IN/CLOCK-OUT TESTS ===")
    
    # Test 2.1: Clock In
    clock_in_data = {
        "work_location": "Main Office - Testing Location",
        "notes": "Starting work day for testing"
    }
    
    response = make_request("POST", "/time-entries/clock-in", clock_in_data, auth_token=admin_token)
    if response and response.status_code == 200:
        clock_in_result = response.json()
        entry_id = clock_in_result.get("id")
        results.log_success("Clock In")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Clock In", error_msg)
        return results, None
    
    # Test 2.2: Get Active Entry
    response = make_request("GET", "/time-entries/my-active", auth_token=admin_token)
    if response and response.status_code == 200:
        active_entry = response.json()
        if active_entry and active_entry.get("id") == entry_id:
            results.log_success("Get Active Entry")
        else:
            results.log_failure("Get Active Entry", "No active entry found or ID mismatch")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Get Active Entry", error_msg)
    
    # Wait a moment to ensure some time passes
    time.sleep(2)
    
    # Test 2.3: Clock Out
    clock_out_data = {
        "notes": "Ending work day for testing"
    }
    
    response = make_request("POST", f"/time-entries/{entry_id}/clock-out", clock_out_data, auth_token=admin_token)
    if response and response.status_code == 200:
        clock_out_result = response.json()
        hours_worked = clock_out_result.get("hours_worked")
        if hours_worked is not None and hours_worked > 0:
            results.log_success("Clock Out")
        else:
            results.log_failure("Clock Out", "Hours worked not calculated properly")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Clock Out", error_msg)
    
    # Test 2.4: Verify Entry in List
    response = make_request("GET", "/time-entries", auth_token=admin_token)
    if response and response.status_code == 200:
        entries = response.json()
        if entries and any(entry.get("id") == entry_id for entry in entries):
            results.log_success("Time Entry in List")
        else:
            results.log_failure("Time Entry in List", "Entry not found in time entries list")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Time Entry in List", error_msg)
    
    return results, entry_id

def test_manual_time_entries(admin_token, admin_user_id):
    """Test 3: Manual Time Entry Management (Admin Feature)"""
    results = TestResults()
    
    print("\n=== MANUAL TIME ENTRY TESTS ===")
    
    # Test 3.1: Create Manual Entry
    now = datetime.utcnow()
    clock_in_time = (now - timedelta(hours=8)).isoformat() + "Z"
    clock_out_time = (now - timedelta(hours=1)).isoformat() + "Z"
    
    manual_entry_data = {
        "user_id": admin_user_id,
        "clock_in": clock_in_time,
        "clock_out": clock_out_time,
        "work_location": "Remote Work - Manual Entry",
        "notes": "Manual entry for testing purposes"
    }
    
    response = make_request("POST", "/time-entries/manual", manual_entry_data, auth_token=admin_token)
    if response and response.status_code == 200:
        manual_entry_result = response.json()
        manual_entry_id = manual_entry_result.get("id")
        hours_worked = manual_entry_result.get("hours_worked")
        if hours_worked and hours_worked > 6:  # Should be around 7 hours
            results.log_success("Create Manual Entry")
        else:
            results.log_failure("Create Manual Entry", f"Hours calculation incorrect: {hours_worked}")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Create Manual Entry", error_msg)
        return results
    
    # Test 3.2: Edit Time Entry
    updated_clock_out = (now - timedelta(minutes=30)).isoformat() + "Z"
    edit_data = {
        "clock_out": updated_clock_out,
        "work_location": "Remote Work - Updated Location",
        "notes": "Updated manual entry for testing"
    }
    
    response = make_request("PUT", f"/time-entries/{manual_entry_id}", edit_data, auth_token=admin_token)
    if response and response.status_code == 200:
        updated_entry = response.json()
        updated_hours = updated_entry.get("hours_worked")
        if updated_hours and updated_hours > 7:  # Should be around 7.5 hours now
            results.log_success("Edit Time Entry")
        else:
            results.log_failure("Edit Time Entry", f"Hours not updated correctly: {updated_hours}")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Edit Time Entry", error_msg)
    
    # Test 3.3: Delete Time Entry
    response = make_request("DELETE", f"/time-entries/{manual_entry_id}", auth_token=admin_token)
    if response and response.status_code == 200:
        results.log_success("Delete Time Entry")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Delete Time Entry", error_msg)
    
    return results

def test_additional_endpoints(admin_token):
    """Test 4: Additional Time Entry Endpoints"""
    results = TestResults()
    
    print("\n=== ADDITIONAL ENDPOINT TESTS ===")
    
    # Test 4.1: Get All Time Entries
    response = make_request("GET", "/time-entries", auth_token=admin_token)
    if response and response.status_code == 200:
        entries = response.json()
        results.log_success("Get All Time Entries")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Get All Time Entries", error_msg)
    
    # Test 4.2: Get Active Entries
    response = make_request("GET", "/time-entries/active", auth_token=admin_token)
    if response and response.status_code == 200:
        active_entries = response.json()
        results.log_success("Get Active Entries")
    else:
        error_msg = f"Status: {response.status_code if response else 'No response'}"
        if response:
            error_msg += f", Response: {response.text}"
        results.log_failure("Get Active Entries", error_msg)
    
    return results

def test_error_scenarios(admin_token):
    """Test 5: Error Scenarios"""
    results = TestResults()
    
    print("\n=== ERROR SCENARIO TESTS ===")
    
    # Test 5.1: Double Clock-In (Should Fail)
    clock_in_data = {
        "work_location": "Test Location",
        "notes": "First clock in"
    }
    
    # First clock in
    response1 = make_request("POST", "/time-entries/clock-in", clock_in_data, auth_token=admin_token)
    if response1 and response1.status_code == 200:
        entry_id = response1.json().get("id")
        
        # Try to clock in again (should fail)
        response2 = make_request("POST", "/time-entries/clock-in", clock_in_data, auth_token=admin_token)
        if response2 and response2.status_code == 400:
            results.log_success("Double Clock-In Prevention")
            
            # Clean up - clock out
            make_request("POST", f"/time-entries/{entry_id}/clock-out", {}, auth_token=admin_token)
        else:
            results.log_failure("Double Clock-In Prevention", "Should have prevented double clock-in")
    else:
        results.log_failure("Double Clock-In Prevention", "Initial clock-in failed")
    
    # Test 5.2: Clock Out Non-Existent Entry
    fake_entry_id = str(uuid.uuid4())
    response = make_request("POST", f"/time-entries/{fake_entry_id}/clock-out", {}, auth_token=admin_token)
    if response and response.status_code == 404:
        results.log_success("Clock Out Non-Existent Entry")
    else:
        results.log_failure("Clock Out Non-Existent Entry", "Should have returned 404")
    
    return results

def main():
    """Main test execution"""
    print("🚀 Starting Employee Management App Backend API Tests")
    print(f"Testing against: {BASE_URL}")
    
    all_results = []
    
    # Test 1: Authentication
    auth_results, admin_token, admin_user_id, company_id = test_authentication()
    all_results.append(auth_results)
    
    if not admin_token:
        print("❌ Authentication failed - cannot continue with other tests")
        return
    
    # Test 2: Clock-In/Clock-Out (Most Important)
    clock_results, entry_id = test_clock_in_clock_out(admin_token, admin_user_id)
    all_results.append(clock_results)
    
    # Test 3: Manual Time Entries (Admin Feature)
    manual_results = test_manual_time_entries(admin_token, admin_user_id)
    all_results.append(manual_results)
    
    # Test 4: Additional Endpoints
    additional_results = test_additional_endpoints(admin_token)
    all_results.append(additional_results)
    
    # Test 5: Error Scenarios
    error_results = test_error_scenarios(admin_token)
    all_results.append(error_results)
    
    # Overall Summary
    print("\n" + "="*50)
    print("OVERALL TEST RESULTS")
    print("="*50)
    
    total_passed = sum(r.passed for r in all_results)
    total_failed = sum(r.failed for r in all_results)
    total_tests = total_passed + total_failed
    
    print(f"Total Tests Run: {total_tests}")
    print(f"Total Passed: {total_passed}")
    print(f"Total Failed: {total_failed}")
    print(f"Success Rate: {(total_passed/total_tests*100):.1f}%" if total_tests > 0 else "No tests run")
    
    if total_failed > 0:
        print(f"\n❌ CRITICAL ISSUES FOUND:")
        for results in all_results:
            for error in results.errors:
                print(f"  - {error}")
    else:
        print(f"\n✅ ALL TESTS PASSED - Clock-In/Clock-Out system is working correctly!")

if __name__ == "__main__":
    main()