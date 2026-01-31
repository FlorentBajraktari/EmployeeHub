import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/services/api';
import { format } from 'date-fns';

interface Employee {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  position: string;
  hourly_rate: number;
}

interface TimeEntry {
  id: string;
  clock_in: string;
  clock_out: string | null;
  work_location: string;
  hours_worked: number | null;
}

interface Material {
  id: string;
  material_name: string;
  quantity: number;
  unit: string;
  date_used: string;
  project_location: string | null;
  notes: string | null;
}

const UNIT_OPTIONS = ['pieces', 'liters', 'kg', 'meters', 'rolls', 'bags', 'boxes'];

export default function EmployeeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'time' | 'materials'>('time');
  
  // Clock-in modal
  const [clockInModalVisible, setClockInModalVisible] = useState(false);
  const [workLocation, setWorkLocation] = useState('');
  const [clockingIn, setClockingIn] = useState(false);
  
  // Material modal
  const [materialModalVisible, setMaterialModalVisible] = useState(false);
  const [materialForm, setMaterialForm] = useState({
    material_name: '',
    quantity: '',
    unit: 'pieces',
    project_location: '',
    notes: '',
  });
  const [savingMaterial, setSavingMaterial] = useState(false);

  const fetchData = async () => {
    try {
      const [empRes, entriesRes, materialsRes] = await Promise.all([
        api.get(`/employees/${id}`),
        api.get('/time-entries', { params: { employee_id: id } }),
        api.get('/materials', { params: { employee_id: id } }),
      ]);
      setEmployee(empRes.data);
      setTimeEntries(entriesRes.data);
      setMaterials(materialsRes.data);
      
      // Check for active entry
      const active = entriesRes.data.find((e: TimeEntry) => !e.clock_out);
      setActiveEntry(active || null);
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load employee data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [id])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleClockIn = async () => {
    if (!workLocation.trim()) {
      Alert.alert('Error', 'Please enter work location');
      return;
    }
    setClockingIn(true);
    try {
      await api.post('/time-entries/clock-in', {
        employee_id: id,
        work_location: workLocation,
      });
      setClockInModalVisible(false);
      setWorkLocation('');
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to clock in');
    } finally {
      setClockingIn(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeEntry) return;
    Alert.alert(
      'Clock Out',
      'Are you sure you want to clock out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clock Out',
          onPress: async () => {
            try {
              await api.post(`/time-entries/${activeEntry.id}/clock-out`, {});
              fetchData();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to clock out');
            }
          },
        },
      ]
    );
  };

  const handleAddMaterial = async () => {
    if (!materialForm.material_name.trim() || !materialForm.quantity) {
      Alert.alert('Error', 'Please fill in material name and quantity');
      return;
    }
    setSavingMaterial(true);
    try {
      await api.post('/materials', {
        employee_id: id,
        material_name: materialForm.material_name,
        quantity: parseFloat(materialForm.quantity),
        unit: materialForm.unit,
        project_location: materialForm.project_location || null,
        notes: materialForm.notes || null,
      });
      setMaterialModalVisible(false);
      setMaterialForm({
        material_name: '',
        quantity: '',
        unit: 'pieces',
        project_location: '',
        notes: '',
      });
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to add material');
    } finally {
      setSavingMaterial(false);
    }
  };

  const handleDeleteMaterial = (material: Material) => {
    Alert.alert(
      'Delete Material',
      `Delete ${material.material_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/materials/${material.id}`);
              fetchData();
            } catch (error) {
              Alert.alert('Error', 'Failed to delete material');
            }
          },
        },
      ]
    );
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

  if (!employee) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>Employee not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const totalHours = timeEntries.reduce((sum, e) => sum + (e.hours_worked || 0), 0);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#f8fafc" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Employee Details</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
        }
      >
        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{employee.name.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.employeeName}>{employee.name}</Text>
          <Text style={styles.employeePosition}>{employee.position}</Text>
          
          <View style={styles.contactRow}>
            {employee.phone && (
              <View style={styles.contactItem}>
                <Ionicons name="call-outline" size={14} color="#64748b" />
                <Text style={styles.contactText}>{employee.phone}</Text>
              </View>
            )}
            {employee.email && (
              <View style={styles.contactItem}>
                <Ionicons name="mail-outline" size={14} color="#64748b" />
                <Text style={styles.contactText}>{employee.email}</Text>
              </View>
            )}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{totalHours.toFixed(1)}</Text>
              <Text style={styles.statLabel}>Total Hours</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>€{employee.hourly_rate}</Text>
              <Text style={styles.statLabel}>Hourly Rate</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{materials.length}</Text>
              <Text style={styles.statLabel}>Materials</Text>
            </View>
          </View>
        </View>

        {/* Clock In/Out Card */}
        <View style={styles.clockCard}>
          {activeEntry ? (
            <>
              <View style={styles.clockStatus}>
                <View style={styles.clockStatusDot} />
                <Text style={styles.clockStatusText}>Currently Working</Text>
              </View>
              <Text style={styles.clockLocation}>
                <Ionicons name="location" size={14} color="#64748b" />
                {' '}{activeEntry.work_location}
              </Text>
              <Text style={styles.clockTime}>
                Since {format(new Date(activeEntry.clock_in), 'HH:mm')}
              </Text>
              <TouchableOpacity style={styles.clockOutButton} onPress={handleClockOut}>
                <Ionicons name="stop-circle" size={20} color="#fff" />
                <Text style={styles.clockOutButtonText}>Clock Out</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={styles.clockStatus}>
                <View style={[styles.clockStatusDot, { backgroundColor: '#64748b' }]} />
                <Text style={styles.clockStatusText}>Not Working</Text>
              </View>
              <TouchableOpacity
                style={styles.clockInButton}
                onPress={() => setClockInModalVisible(true)}
              >
                <Ionicons name="play-circle" size={20} color="#fff" />
                <Text style={styles.clockInButtonText}>Clock In</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Tabs */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'time' && styles.tabActive]}
            onPress={() => setActiveTab('time')}
          >
            <Ionicons
              name="time-outline"
              size={18}
              color={activeTab === 'time' ? '#3b82f6' : '#64748b'}
            />
            <Text style={[styles.tabText, activeTab === 'time' && styles.tabTextActive]}>
              Time Entries
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'materials' && styles.tabActive]}
            onPress={() => setActiveTab('materials')}
          >
            <Ionicons
              name="cube-outline"
              size={18}
              color={activeTab === 'materials' ? '#3b82f6' : '#64748b'}
            />
            <Text style={[styles.tabText, activeTab === 'materials' && styles.tabTextActive]}>
              Materials Used
            </Text>
          </TouchableOpacity>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {activeTab === 'time' ? (
            timeEntries.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="time-outline" size={32} color="#64748b" />
                <Text style={styles.emptyText}>No time entries yet</Text>
              </View>
            ) : (
              timeEntries.slice(0, 10).map((entry) => (
                <View key={entry.id} style={styles.entryCard}>
                  <View style={styles.entryDate}>
                    <Text style={styles.entryDateDay}>
                      {format(new Date(entry.clock_in), 'd')}
                    </Text>
                    <Text style={styles.entryDateMonth}>
                      {format(new Date(entry.clock_in), 'MMM')}
                    </Text>
                  </View>
                  <View style={styles.entryDetails}>
                    <Text style={styles.entryLocation}>{entry.work_location || 'No location'}</Text>
                    <Text style={styles.entryTimes}>
                      {format(new Date(entry.clock_in), 'HH:mm')} - 
                      {entry.clock_out
                        ? format(new Date(entry.clock_out), 'HH:mm')
                        : 'Active'}
                    </Text>
                  </View>
                  <View style={styles.entryHours}>
                    <Text style={styles.entryHoursNumber}>
                      {entry.hours_worked ? entry.hours_worked.toFixed(1) : '-'}
                    </Text>
                    <Text style={styles.entryHoursLabel}>hrs</Text>
                  </View>
                </View>
              ))
            )
          ) : (
            <>
              <TouchableOpacity
                style={styles.addMaterialButton}
                onPress={() => setMaterialModalVisible(true)}
              >
                <Ionicons name="add" size={20} color="#fff" />
                <Text style={styles.addMaterialButtonText}>Add Material Used</Text>
              </TouchableOpacity>

              {materials.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="cube-outline" size={32} color="#64748b" />
                  <Text style={styles.emptyText}>No materials recorded</Text>
                </View>
              ) : (
                materials.map((material) => (
                  <View key={material.id} style={styles.materialCard}>
                    <View style={styles.materialIcon}>
                      <Ionicons name="cube" size={20} color="#f59e0b" />
                    </View>
                    <View style={styles.materialDetails}>
                      <Text style={styles.materialName}>{material.material_name}</Text>
                      <Text style={styles.materialInfo}>
                        {format(new Date(material.date_used), 'MMM d, yyyy')}
                        {material.project_location && ` • ${material.project_location}`}
                      </Text>
                    </View>
                    <View style={styles.materialQuantity}>
                      <Text style={styles.materialQuantityText}>
                        {material.quantity} {material.unit}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => handleDeleteMaterial(material)}
                    >
                      <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </>
          )}
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Clock In Modal */}
      <Modal visible={clockInModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Clock In - {employee.name}</Text>
              <TouchableOpacity onPress={() => setClockInModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Work Location / Project *</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter work location or project name"
                placeholderTextColor="#64748b"
                value={workLocation}
                onChangeText={setWorkLocation}
              />
            </View>

            <TouchableOpacity
              style={[styles.saveButton, clockingIn && styles.saveButtonDisabled]}
              onPress={handleClockIn}
              disabled={clockingIn}
            >
              {clockingIn ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>Clock In</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Material Modal */}
      <Modal visible={materialModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Material Used</Text>
              <TouchableOpacity onPress={() => setMaterialModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Material Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Wall Paint, Primer, Brush"
                placeholderTextColor="#64748b"
                value={materialForm.material_name}
                onChangeText={(text) => setMaterialForm({ ...materialForm, material_name: text })}
              />

              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Quantity *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    placeholderTextColor="#64748b"
                    value={materialForm.quantity}
                    onChangeText={(text) => setMaterialForm({ ...materialForm, quantity: text })}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.inputLabel}>Unit</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.unitSelector}>
                    {UNIT_OPTIONS.map((unit) => (
                      <TouchableOpacity
                        key={unit}
                        style={[
                          styles.unitOption,
                          materialForm.unit === unit && styles.unitOptionActive,
                        ]}
                        onPress={() => setMaterialForm({ ...materialForm, unit })}
                      >
                        <Text
                          style={[
                            styles.unitOptionText,
                            materialForm.unit === unit && styles.unitOptionTextActive,
                          ]}
                        >
                          {unit}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </View>

              <Text style={styles.inputLabel}>Project Location</Text>
              <TextInput
                style={styles.input}
                placeholder="Where was this used?"
                placeholderTextColor="#64748b"
                value={materialForm.project_location}
                onChangeText={(text) => setMaterialForm({ ...materialForm, project_location: text })}
              />

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Additional notes"
                placeholderTextColor="#64748b"
                value={materialForm.notes}
                onChangeText={(text) => setMaterialForm({ ...materialForm, notes: text })}
                multiline
                numberOfLines={3}
              />
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveButton, savingMaterial && styles.saveButtonDisabled]}
              onPress={handleAddMaterial}
              disabled={savingMaterial}
            >
              {savingMaterial ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>Add Material</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  errorText: {
    color: '#ef4444',
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
  },
  profileCard: {
    backgroundColor: '#1e293b',
    margin: 16,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
  },
  employeeName: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: '600',
  },
  employeePosition: {
    color: '#94a3b8',
    fontSize: 15,
    marginTop: 4,
  },
  contactRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    marginTop: 12,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  contactText: {
    color: '#64748b',
    fontSize: 13,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: 'bold',
  },
  statLabel: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    backgroundColor: '#334155',
  },
  clockCard: {
    backgroundColor: '#1e293b',
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  clockStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  clockStatusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22c55e',
  },
  clockStatusText: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '500',
  },
  clockLocation: {
    color: '#94a3b8',
    fontSize: 14,
  },
  clockTime: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 4,
    marginBottom: 12,
  },
  clockInButton: {
    backgroundColor: '#22c55e',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    marginTop: 8,
  },
  clockInButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  clockOutButton: {
    backgroundColor: '#ef4444',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  clockOutButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 12,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#1e293b',
    borderRadius: 12,
    gap: 6,
  },
  tabActive: {
    backgroundColor: '#1e3a5f',
  },
  tabText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '500',
  },
  tabTextActive: {
    color: '#3b82f6',
  },
  content: {
    paddingHorizontal: 16,
  },
  emptyCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 32,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: '#64748b',
    fontSize: 14,
  },
  entryCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  entryDate: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  entryDateDay: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: 'bold',
  },
  entryDateMonth: {
    color: '#64748b',
    fontSize: 10,
    textTransform: 'uppercase',
  },
  entryDetails: {
    flex: 1,
  },
  entryLocation: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '500',
  },
  entryTimes: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  entryHours: {
    alignItems: 'flex-end',
  },
  entryHoursNumber: {
    color: '#3b82f6',
    fontSize: 18,
    fontWeight: 'bold',
  },
  entryHoursLabel: {
    color: '#64748b',
    fontSize: 11,
  },
  addMaterialButton: {
    backgroundColor: '#f59e0b',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    marginBottom: 16,
  },
  addMaterialButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  materialCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  materialIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#422006',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  materialDetails: {
    flex: 1,
  },
  materialName: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '500',
  },
  materialInfo: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2,
  },
  materialQuantity: {
    marginRight: 8,
  },
  materialQuantityText: {
    color: '#f59e0b',
    fontSize: 14,
    fontWeight: '600',
  },
  deleteButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#7f1d1d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1e293b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
  },
  modalForm: {
    padding: 20,
  },
  inputLabel: {
    color: '#94a3b8',
    fontSize: 14,
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 16,
    color: '#f8fafc',
    fontSize: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
  },
  unitSelector: {
    marginBottom: 16,
  },
  unitOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#0f172a',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  unitOptionActive: {
    backgroundColor: '#f59e0b',
    borderColor: '#f59e0b',
  },
  unitOptionText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  unitOptionTextActive: {
    color: '#fff',
  },
  saveButton: {
    backgroundColor: '#3b82f6',
    margin: 20,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
