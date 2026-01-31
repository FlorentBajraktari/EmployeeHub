import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/auth/login');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
      </View>

      <View style={styles.profileSection}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {user?.name?.charAt(0).toUpperCase() || 'U'}
          </Text>
        </View>
        <Text style={styles.userName}>{user?.name}</Text>
        <Text style={styles.userEmail}>{user?.email}</Text>
        <View style={styles.badge}>
          <Ionicons name="shield-checkmark" size={14} color="#3b82f6" />
          <Text style={styles.badgeText}>Manager</Text>
        </View>
      </View>

      <View style={styles.menuSection}>
        <Text style={styles.menuSectionTitle}>Company</Text>
        <View style={styles.companyCard}>
          <View style={styles.companyLogo}>
            <Ionicons name="business" size={32} color="#3b82f6" />
          </View>
          <View>
            <Text style={styles.companyName}>MGB Maler</Text>
            <Text style={styles.companyInfo}>Painting Company</Text>
          </View>
        </View>
      </View>

      <View style={styles.menuSection}>
        <Text style={styles.menuSectionTitle}>Quick Actions</Text>
        
        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(tabs)/employees')}>
          <View style={[styles.menuIcon, { backgroundColor: '#1e3a5f' }]}>
            <Ionicons name="people" size={20} color="#3b82f6" />
          </View>
          <View style={styles.menuContent}>
            <Text style={styles.menuText}>Manage Employees</Text>
            <Text style={styles.menuSubtext}>Add, edit, or remove employees</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#64748b" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(tabs)/calendar')}>
          <View style={[styles.menuIcon, { backgroundColor: '#1e3b2f' }]}>
            <Ionicons name="calendar" size={20} color="#22c55e" />
          </View>
          <View style={styles.menuContent}>
            <Text style={styles.menuText}>Schedule Management</Text>
            <Text style={styles.menuSubtext}>Plan work schedules</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#64748b" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(tabs)/reports')}>
          <View style={[styles.menuIcon, { backgroundColor: '#422006' }]}>
            <Ionicons name="bar-chart" size={20} color="#f59e0b" />
          </View>
          <View style={styles.menuContent}>
            <Text style={styles.menuText}>View Reports</Text>
            <Text style={styles.menuSubtext}>Hours and materials reports</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#64748b" />
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#ef4444" />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
        
        <Text style={styles.versionText}>MGB Maler v1.0.0</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  profileSection: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 32,
    fontWeight: 'bold',
  },
  userName: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: '600',
  },
  userEmail: {
    color: '#64748b',
    fontSize: 14,
    marginTop: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e3a5f',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginTop: 12,
    gap: 6,
  },
  badgeText: {
    color: '#3b82f6',
    fontSize: 13,
    fontWeight: '500',
  },
  menuSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  menuSectionTitle: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  companyCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  companyLogo: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#1e3a5f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyName: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '600',
  },
  companyInfo: {
    color: '#64748b',
    fontSize: 14,
    marginTop: 2,
  },
  menuItem: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  menuIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuContent: {
    flex: 1,
  },
  menuText: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '500',
  },
  menuSubtext: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  footer: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 24,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  logoutText: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: '500',
  },
  versionText: {
    color: '#475569',
    fontSize: 12,
    marginTop: 8,
  },
});
