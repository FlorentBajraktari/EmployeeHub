import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { format, parseISO } from 'date-fns';

interface Member {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  position: string | null;
  profile_photo: string | null;
  role: string;
  assigned_car_id: string | null;
  assigned_car_info: string | null;
  company_name: string | null;
  created_at: string;
}

interface TimeEntry {
  id: string;
  user_id: string;
  user_name: string;
  clock_in: string;
  clock_out: string | null;
  work_location: string;
  hours_worked: number | null;
  notes?: string;
}

interface Car {
  id: string;
  name: string;
  plate_number: string;
  assigned_to: string | null;
}

export default function MemberDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isAdmin, user } = useAuth();
  
  const [member, setMember] = useState<Member | null>(null);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', phone: '', position: '' });
  const [saving, setSaving] = useState(false);
  
  // Car assignment modal
  const [carModalVisible, setCarModalVisible] = useState(false);
  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
  
  // Manual time entry modal
  const [timeModalVisible, setTimeModalVisible] = useState(false);
  const [timeForm, setTimeForm] = useState({
    clock_in_date: '',
    clock_in_time: '',
    clock_out_date: '',
    clock_out_time: '',
    work_location: '',
    notes: '',
  });
  const [savingTime, setSavingTime] = useState(false);

  const fetchData = async () => {
    try {
      const [memberRes, entriesRes, carsRes] = await Promise.all([
        api.get(`/team/${id}`),
        api.get(`/time-entries?user_id=${id}`),
        isAdmin ? api.get('/cars') : Promise.resolve({ data: [] }),
      ]);
      
      setMember(memberRes.data);
      setTimeEntries(entriesRes.data);
      setCars(carsRes.data);
      
      setEditForm({
        name: memberRes.data.name || '',
        phone: memberRes.data.phone || '',
        position: memberRes.data.position || '',
      });
      setSelectedCarId(memberRes.data.assigned_car_id);
    } catch (error) {
      console.error('Error fetching member:', error);
      Alert.alert('Error', 'Failed to load member details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (id) fetchData();
  }, [id]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    try {
      await api.put(`/team/${id}`, {
        name: editForm.name || null,
        phone: editForm.phone || null,
        position: editForm.position || null,
      });
      setEditModalVisible(false);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignCar = async () => {
    try {
      // If there's a currently assigned car, unassign it first
      if (member?.assigned_car_id) {
        await api.put(`/cars/${member.assigned_car_id}`, { assigned_to: null });
      }
      
      // Assign new car if selected
      if (selectedCarId) {
        await api.put(`/cars/${selectedCarId}`, { assigned_to: id });
      }
      
      setCarModalVisible(false);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to assign car');
    }
  };

  const handleAddTimeEntry = async () => {
    if (!timeForm.clock_in_date || !timeForm.clock_in_time || 
        !timeForm.clock_out_date || !timeForm.clock_out_time || 
        !timeForm.work_location.trim()) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }
    
    setSavingTime(true);
    try {
      const clockIn = `${timeForm.clock_in_date}T${timeForm.clock_in_time}:00`;
      const clockOut = `${timeForm.clock_out_date}T${timeForm.clock_out_time}:00`;
      
      await api.post('/time-entries/manual', {
        user_id: id,
        clock_in: clockIn,
        clock_out: clockOut,
        work_location: timeForm.work_location,
        notes: timeForm.notes || null,
      });
      
      setTimeModalVisible(false);
      setTimeForm({
        clock_in_date: '',
        clock_in_time: '',
        clock_out_date: '',
        clock_out_time: '',
        work_location: '',
        notes: '',
      });
      fetchData();
      Alert.alert('Success', 'Time entry added');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to add entry');
    } finally {
      setSavingTime(false);
    }
  };

  const handleDeleteEntry = (entry: TimeEntry) => {
    Alert.alert('Delete Entry', 'Are you sure you want to delete this time entry?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/time-entries/${entry.id}`);
            fetchData();
          } catch (error) {
            Alert.alert('Error', 'Failed to delete entry');
          }
        },
      },
    ]);
  };

  const formatTimeEntry = (entry: TimeEntry) => {
    const clockIn = parseISO(entry.clock_in);
    const clockOut = entry.clock_out ? parseISO(entry.clock_out) : null;
    return {
      date: format(clockIn, 'MMM d, yyyy'),
      clockIn: format(clockIn, 'HH:mm'),
      clockOut: clockOut ? format(clockOut, 'HH:mm') : 'Active',
      hours: entry.hours_worked ? `${entry.hours_worked.toFixed(1)}h` : '-',
    };
  };

  const openTimeModal = () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    setTimeForm({
      clock_in_date: today,
      clock_in_time: '08:00',
      clock_out_date: today,
      clock_out_time: '17:00',
      work_location: '',
      notes: '',
    });
    setTimeModalVisible(true);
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

  if (!member) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color="#ef4444" />
          <Text style={styles.errorText}>Member not found</Text>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Calculate total hours
  const totalHours = timeEntries.reduce((sum, e) => sum + (e.hours_worked || 0), 0);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#f8fafc" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Team Member</Text>
          {isAdmin && member.id !== user?.id && (
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditModalVisible(true)}>
              <Ionicons name="create-outline" size={22} color="#3b82f6" />
            </TouchableOpacity>
          )}
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          {member.profile_photo ? (
            <Image source={{ uri: member.profile_photo }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{member.name.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <Text style={styles.memberName}>{member.name}</Text>
          <Text style={styles.memberEmail}>{member.email}</Text>
          
          <View style={styles.badges}>
            <View style={[styles.badge, styles.roleBadge]}>
              <Ionicons name="shield-checkmark" size={14} color="#3b82f6" />
              <Text style={styles.badgeText}>{member.role === 'admin' ? 'Admin' : 'Employee'}</Text>
            </View>
            {member.position && (
              <View style={[styles.badge, styles.positionBadge]}>
                <Ionicons name="briefcase" size={14} color="#22c55e" />
                <Text style={[styles.badgeText, { color: '#22c55e' }]}>{member.position}</Text>
              </View>
            )}
          </View>
          
          {member.phone && (
            <View style={styles.infoRow}>
              <Ionicons name="call" size={16} color="#64748b" />
              <Text style={styles.infoText}>{member.phone}</Text>
            </View>
          )}
        </View>

        {/* Car Assignment */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Assigned Vehicle</Text>
            {isAdmin && (
              <TouchableOpacity onPress={() => setCarModalVisible(true)}>
                <Text style={styles.editLink}>Change</Text>
              </TouchableOpacity>
            )}
          </View>
          
          {member.assigned_car_info ? (
            <View style={styles.carCard}>
              <View style={styles.carIcon}>
                <Ionicons name="car" size={24} color="#3b82f6" />
              </View>
              <Text style={styles.carName}>{member.assigned_car_info}</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="car-outline" size={32} color="#64748b" />
              <Text style={styles.emptyText}>No vehicle assigned</Text>
            </View>
          )}
        </View>

        {/* Time Entries */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Time Entries</Text>
            {isAdmin && (
              <TouchableOpacity onPress={openTimeModal}>
                <Text style={styles.editLink}>+ Add Entry</Text>
              </TouchableOpacity>
            )}
          </View>
          
          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{timeEntries.length}</Text>
              <Text style={styles.statLabel}>Entries</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{totalHours.toFixed(1)}h</Text>
              <Text style={styles.statLabel}>Total Hours</Text>
            </View>
          </View>
          
          {timeEntries.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="time-outline" size={32} color="#64748b" />
              <Text style={styles.emptyText}>No time entries yet</Text>
            </View>
          ) : (
            timeEntries.slice(0, 10).map((entry) => {
              const formatted = formatTimeEntry(entry);
              return (
                <View key={entry.id} style={styles.entryCard}>
                  <View style={styles.entryIcon}>
                    <Ionicons 
                      name={entry.clock_out ? "checkmark-circle" : "time"} 
                      size={20} 
                      color={entry.clock_out ? "#22c55e" : "#f59e0b"} 
                    />
                  </View>
                  <View style={styles.entryInfo}>
                    <Text style={styles.entryDate}>{formatted.date}</Text>
                    <Text style={styles.entryDetails}>
                      {formatted.clockIn} - {formatted.clockOut}
                      {entry.work_location && ` • ${entry.work_location}`}
                    </Text>
                  </View>
                  <Text style={[styles.entryHours, !entry.clock_out && styles.entryActive]}>
                    {formatted.hours}
                  </Text>
                  {isAdmin && (
                    <TouchableOpacity 
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteEntry(entry)}
                    >
                      <Ionicons name="trash-outline" size={16} color="#ef4444" />
                    </TouchableOpacity>
                  )}
                </View>
              );
            })
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Edit Modal */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Member</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Name</Text>
              <TextInput
                style={styles.input}
                placeholder="Full name"
                placeholderTextColor="#64748b"
                value={editForm.name}
                onChangeText={(t) => setEditForm({ ...editForm, name: t })}
              />
              
              <Text style={styles.inputLabel}>Phone</Text>
              <TextInput
                style={styles.input}
                placeholder="Phone number"
                placeholderTextColor="#64748b"
                value={editForm.phone}
                onChangeText={(t) => setEditForm({ ...editForm, phone: t })}
                keyboardType="phone-pad"
              />
              
              <Text style={styles.inputLabel}>Position</Text>
              <TextInput
                style={styles.input}
                placeholder="Job position"
                placeholderTextColor="#64748b"
                value={editForm.position}
                onChangeText={(t) => setEditForm({ ...editForm, position: t })}
              />
            </ScrollView>
            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={handleSaveEdit}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save Changes</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Car Assignment Modal */}
      <Modal visible={carModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Vehicle</Text>
              <TouchableOpacity onPress={() => setCarModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalForm}>
              <TouchableOpacity
                style={[styles.carOption, !selectedCarId && styles.carOptionActive]}
                onPress={() => setSelectedCarId(null)}
              >
                <Ionicons name="close-circle" size={20} color={!selectedCarId ? "#fff" : "#64748b"} />
                <Text style={[styles.carOptionText, !selectedCarId && styles.carOptionTextActive]}>
                  No Vehicle
                </Text>
              </TouchableOpacity>
              
              {cars.map((car) => (
                <TouchableOpacity
                  key={car.id}
                  style={[styles.carOption, selectedCarId === car.id && styles.carOptionActive]}
                  onPress={() => setSelectedCarId(car.id)}
                >
                  <Ionicons name="car" size={20} color={selectedCarId === car.id ? "#fff" : "#64748b"} />
                  <View style={styles.carOptionInfo}>
                    <Text style={[styles.carOptionText, selectedCarId === car.id && styles.carOptionTextActive]}>
                      {car.name}
                    </Text>
                    <Text style={styles.carOptionPlate}>{car.plate_number}</Text>
                  </View>
                  {car.assigned_to && car.assigned_to !== id && (
                    <Text style={styles.carAssigned}>Assigned</Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.saveButton} onPress={handleAssignCar}>
              <Text style={styles.saveButtonText}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Time Entry Modal */}
      <Modal visible={timeModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Time Entry</Text>
              <TouchableOpacity onPress={() => setTimeModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Clock In Date *</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#64748b"
                value={timeForm.clock_in_date}
                onChangeText={(t) => setTimeForm({ ...timeForm, clock_in_date: t })}
              />
              
              <Text style={styles.inputLabel}>Clock In Time *</Text>
              <TextInput
                style={styles.input}
                placeholder="HH:MM"
                placeholderTextColor="#64748b"
                value={timeForm.clock_in_time}
                onChangeText={(t) => setTimeForm({ ...timeForm, clock_in_time: t })}
              />
              
              <Text style={styles.inputLabel}>Clock Out Date *</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#64748b"
                value={timeForm.clock_out_date}
                onChangeText={(t) => setTimeForm({ ...timeForm, clock_out_date: t })}
              />
              
              <Text style={styles.inputLabel}>Clock Out Time *</Text>
              <TextInput
                style={styles.input}
                placeholder="HH:MM"
                placeholderTextColor="#64748b"
                value={timeForm.clock_out_time}
                onChangeText={(t) => setTimeForm({ ...timeForm, clock_out_time: t })}
              />
              
              <Text style={styles.inputLabel}>Work Location *</Text>
              <TextInput
                style={styles.input}
                placeholder="Where was the work done?"
                placeholderTextColor="#64748b"
                value={timeForm.work_location}
                onChangeText={(t) => setTimeForm({ ...timeForm, work_location: t })}
              />
              
              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                placeholder="Additional notes..."
                placeholderTextColor="#64748b"
                value={timeForm.notes}
                onChangeText={(t) => setTimeForm({ ...timeForm, notes: t })}
                multiline
              />
            </ScrollView>
            <TouchableOpacity
              style={[styles.saveButton, savingTime && styles.saveButtonDisabled]}
              onPress={handleAddTimeEntry}
              disabled={savingTime}
            >
              {savingTime ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Add Entry</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  errorText: { color: '#f8fafc', fontSize: 18, marginTop: 16 },
  backButton: { marginTop: 20, padding: 12, backgroundColor: '#3b82f6', borderRadius: 8 },
  backButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 20, fontWeight: '600', color: '#f8fafc' },
  editBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  
  profileCard: { backgroundColor: '#1e293b', margin: 16, borderRadius: 16, padding: 24, alignItems: 'center' },
  avatar: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarText: { color: '#fff', fontSize: 40, fontWeight: 'bold' },
  memberName: { color: '#f8fafc', fontSize: 24, fontWeight: '600', marginTop: 16 },
  memberEmail: { color: '#64748b', fontSize: 14, marginTop: 4 },
  badges: { flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, gap: 6 },
  roleBadge: { backgroundColor: '#1e3a5f' },
  positionBadge: { backgroundColor: '#14532d' },
  badgeText: { color: '#3b82f6', fontSize: 13, fontWeight: '500' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  infoText: { color: '#94a3b8', fontSize: 14 },
  
  section: { marginHorizontal: 16, marginTop: 24 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: '#f8fafc', fontSize: 18, fontWeight: '600' },
  editLink: { color: '#3b82f6', fontSize: 14, fontWeight: '500' },
  
  carCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center' },
  carIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#1e3a5f', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  carName: { color: '#f8fafc', fontSize: 16, fontWeight: '500' },
  
  emptyCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 24, alignItems: 'center', gap: 8 },
  emptyText: { color: '#64748b', fontSize: 14 },
  
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: '#1e293b', borderRadius: 12, padding: 16, alignItems: 'center' },
  statValue: { color: '#3b82f6', fontSize: 24, fontWeight: 'bold' },
  statLabel: { color: '#64748b', fontSize: 12, marginTop: 4 },
  
  entryCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center' },
  entryIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  entryInfo: { flex: 1 },
  entryDate: { color: '#f8fafc', fontSize: 14, fontWeight: '500' },
  entryDetails: { color: '#64748b', fontSize: 12, marginTop: 2 },
  entryHours: { color: '#22c55e', fontSize: 15, fontWeight: '600', marginRight: 8 },
  entryActive: { color: '#f59e0b' },
  deleteBtn: { padding: 8 },
  
  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1e293b', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#334155' },
  modalTitle: { fontSize: 18, fontWeight: '600', color: '#f8fafc' },
  modalForm: { padding: 20 },
  inputLabel: { color: '#94a3b8', fontSize: 14, marginBottom: 8 },
  input: { backgroundColor: '#0f172a', borderRadius: 12, padding: 16, color: '#f8fafc', fontSize: 16, marginBottom: 16, borderWidth: 1, borderColor: '#334155' },
  saveButton: { backgroundColor: '#3b82f6', margin: 20, padding: 16, borderRadius: 12, alignItems: 'center' },
  saveButtonDisabled: { opacity: 0.7 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  
  carOption: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: '#0f172a', borderRadius: 12, marginBottom: 8, gap: 12 },
  carOptionActive: { backgroundColor: '#3b82f6' },
  carOptionInfo: { flex: 1 },
  carOptionText: { color: '#94a3b8', fontSize: 15, fontWeight: '500' },
  carOptionTextActive: { color: '#fff' },
  carOptionPlate: { color: '#64748b', fontSize: 12, marginTop: 2 },
  carAssigned: { color: '#f59e0b', fontSize: 11, fontWeight: '500' },
});
