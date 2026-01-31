import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../../src/services/api';
import { format } from 'date-fns';

interface Employee {
  id: string;
  name: string;
  position: string;
}

interface TimeEntry {
  id: string;
  employee_id: string;
  employee_name: string;
  clock_in: string;
  clock_out: string | null;
  work_location: string;
}

interface Schedule {
  id: string;
  employee_id: string;
  employee_name: string;
  status: string;
  work_location: string | null;
}

export default function DashboardScreen() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [activeEntries, setActiveEntries] = useState<TimeEntry[]>([]);
  const [todaySchedules, setTodaySchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();

  const fetchData = async () => {
    try {
      const [empRes, activeRes, schedRes] = await Promise.all([
        api.get('/employees'),
        api.get('/time-entries/active'),
        api.get(`/schedules?date=${format(new Date(), 'yyyy-MM-dd')}`),
      ]);
      setEmployees(empRes.data);
      setActiveEntries(activeRes.data);
      setTodaySchedules(schedRes.data);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'working': return '#22c55e';
      case 'free_day': return '#64748b';
      case 'sick': return '#ef4444';
      case 'vacation': return '#f59e0b';
      default: return '#64748b';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'working': return 'Working';
      case 'free_day': return 'Free Day';
      case 'sick': return 'Sick';
      case 'vacation': return 'Vacation';
      default: return status;
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Welcome back!</Text>
            <Text style={styles.title}>MGB Maler</Text>
          </View>
          <View style={styles.dateContainer}>
            <Ionicons name="calendar" size={16} color="#64748b" />
            <Text style={styles.dateText}>{format(new Date(), 'EEE, MMM d')}</Text>
          </View>
        </View>

        {/* Stats Cards */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: '#1e3a5f' }]}>
            <Ionicons name="people" size={24} color="#3b82f6" />
            <Text style={styles.statNumber}>{employees.length}</Text>
            <Text style={styles.statLabel}>Employees</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#1e3b2f' }]}>
            <Ionicons name="time" size={24} color="#22c55e" />
            <Text style={styles.statNumber}>{activeEntries.length}</Text>
            <Text style={styles.statLabel}>Clocked In</Text>
          </View>
        </View>

        {/* Currently Working */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Currently Working</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/employees')}>
              <Text style={styles.seeAllText}>See all</Text>
            </TouchableOpacity>
          </View>
          {activeEntries.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="moon-outline" size={32} color="#64748b" />
              <Text style={styles.emptyText}>No employees clocked in</Text>
            </View>
          ) : (
            activeEntries.slice(0, 5).map((entry) => (
              <View key={entry.id} style={styles.activeCard}>
                <View style={styles.activeInfo}>
                  <View style={styles.avatarSmall}>
                    <Text style={styles.avatarText}>
                      {entry.employee_name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.activeName}>{entry.employee_name}</Text>
                    <Text style={styles.activeLocation}>
                      <Ionicons name="location" size={12} color="#64748b" />
                      {' '}{entry.work_location || 'No location'}
                    </Text>
                  </View>
                </View>
                <View style={styles.activeTime}>
                  <Text style={styles.clockInText}>Clocked in</Text>
                  <Text style={styles.clockInTime}>
                    {format(new Date(entry.clock_in), 'HH:mm')}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Today's Schedule */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Today's Schedule</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/calendar')}>
              <Text style={styles.seeAllText}>Calendar</Text>
            </TouchableOpacity>
          </View>
          {todaySchedules.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={32} color="#64748b" />
              <Text style={styles.emptyText}>No schedules for today</Text>
            </View>
          ) : (
            todaySchedules.slice(0, 5).map((schedule) => (
              <View key={schedule.id} style={styles.scheduleCard}>
                <View style={styles.scheduleInfo}>
                  <View style={[styles.statusDot, { backgroundColor: getStatusColor(schedule.status) }]} />
                  <View>
                    <Text style={styles.scheduleName}>{schedule.employee_name}</Text>
                    <Text style={styles.scheduleLocation}>
                      {schedule.work_location || getStatusLabel(schedule.status)}
                    </Text>
                  </View>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(schedule.status) + '20' }]}>
                  <Text style={[styles.statusText, { color: getStatusColor(schedule.status) }]}>
                    {getStatusLabel(schedule.status)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
  },
  greeting: {
    fontSize: 14,
    color: '#64748b',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  dateText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    gap: 8,
  },
  statNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  statLabel: {
    fontSize: 13,
    color: '#94a3b8',
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
  },
  seeAllText: {
    fontSize: 14,
    color: '#3b82f6',
  },
  emptyCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: '#64748b',
    fontSize: 14,
  },
  activeCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  activeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  activeName: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '500',
  },
  activeLocation: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  activeTime: {
    alignItems: 'flex-end',
  },
  clockInText: {
    color: '#64748b',
    fontSize: 12,
  },
  clockInTime: {
    color: '#22c55e',
    fontSize: 15,
    fontWeight: '600',
  },
  scheduleCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  scheduleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  scheduleName: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '500',
  },
  scheduleLocation: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
