import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Calendar } from 'react-native-calendars';
import { format, startOfWeek, addDays } from 'date-fns';
import { api } from '../../src/services/api';

interface Employee {
  id: string;
  name: string;
}

interface Schedule {
  id: string;
  employee_id: string;
  employee_name: string;
  date: string;
  status: string;
  work_location: string | null;
  notes: string | null;
}

const STATUS_OPTIONS = [
  { value: 'working', label: 'Working', color: '#22c55e' },
  { value: 'free_day', label: 'Free Day', color: '#64748b' },
  { value: 'sick', label: 'Sick', color: '#ef4444' },
  { value: 'vacation', label: 'Vacation', color: '#f59e0b' },
];

export default function CalendarScreen() {
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState({
    status: 'working',
    work_location: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');

  const fetchData = async () => {
    try {
      const [empRes, schedRes] = await Promise.all([
        api.get('/employees'),
        api.get('/schedules', {
          params: {
            start_date: format(startOfWeek(new Date(selectedDate)), 'yyyy-MM-dd'),
            end_date: format(addDays(startOfWeek(new Date(selectedDate)), 6), 'yyyy-MM-dd'),
          },
        }),
      ]);
      setEmployees(empRes.data);
      setSchedules(schedRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [selectedDate])
  );

  const getMarkedDates = () => {
    const marked: any = {};
    schedules.forEach((s) => {
      const color = STATUS_OPTIONS.find((o) => o.value === s.status)?.color || '#64748b';
      if (!marked[s.date]) {
        marked[s.date] = { dots: [] };
      }
      marked[s.date].dots.push({ color });
    });
    marked[selectedDate] = {
      ...marked[selectedDate],
      selected: true,
      selectedColor: '#3b82f6',
    };
    return marked;
  };

  const getDaySchedules = (date: string) => {
    return schedules.filter((s) => s.date === date);
  };

  const getEmployeeSchedule = (employeeId: string, date: string) => {
    return schedules.find((s) => s.employee_id === employeeId && s.date === date);
  };

  const openScheduleModal = (employee: Employee) => {
    setSelectedEmployee(employee);
    const existingSchedule = getEmployeeSchedule(employee.id, selectedDate);
    if (existingSchedule) {
      setFormData({
        status: existingSchedule.status,
        work_location: existingSchedule.work_location || '',
        notes: existingSchedule.notes || '',
      });
    } else {
      setFormData({ status: 'working', work_location: '', notes: '' });
    }
    setModalVisible(true);
  };

  const handleSaveSchedule = async () => {
    if (!selectedEmployee) return;
    setSaving(true);
    try {
      await api.post('/schedules', {
        employee_id: selectedEmployee.id,
        date: selectedDate,
        status: formData.status,
        work_location: formData.work_location || null,
        notes: formData.notes || null,
      });
      setModalVisible(false);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to save schedule');
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    return STATUS_OPTIONS.find((o) => o.value === status)?.color || '#64748b';
  };

  const getStatusLabel = (status: string) => {
    return STATUS_OPTIONS.find((o) => o.value === status)?.label || status;
  };

  const renderWeekView = () => {
    const weekStart = startOfWeek(new Date(selectedDate));
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.weekView}>
        <View>
          {/* Header Row */}
          <View style={styles.weekRow}>
            <View style={styles.weekNameCell}>
              <Text style={styles.weekHeaderText}>Employee</Text>
            </View>
            {days.map((day) => (
              <View key={day.toISOString()} style={styles.weekDayCell}>
                <Text style={styles.weekDayName}>{format(day, 'EEE')}</Text>
                <Text style={styles.weekDayNumber}>{format(day, 'd')}</Text>
              </View>
            ))}
          </View>

          {/* Employee Rows */}
          {employees.map((emp) => (
            <View key={emp.id} style={styles.weekRow}>
              <View style={styles.weekNameCell}>
                <Text style={styles.weekEmployeeName} numberOfLines={1}>
                  {emp.name}
                </Text>
              </View>
              {days.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const schedule = getEmployeeSchedule(emp.id, dateStr);
                return (
                  <TouchableOpacity
                    key={day.toISOString()}
                    style={[
                      styles.weekScheduleCell,
                      schedule && { backgroundColor: getStatusColor(schedule.status) + '30' },
                    ]}
                    onPress={() => {
                      setSelectedDate(dateStr);
                      openScheduleModal(emp);
                    }}
                  >
                    {schedule ? (
                      <View style={styles.weekScheduleContent}>
                        <View
                          style={[
                            styles.weekStatusDot,
                            { backgroundColor: getStatusColor(schedule.status) },
                          ]}
                        />
                        <Text style={styles.weekScheduleText} numberOfLines={2}>
                          {schedule.work_location || getStatusLabel(schedule.status)}
                        </Text>
                      </View>
                    ) : (
                      <Ionicons name="add" size={16} color="#64748b" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Calendar</Text>
        <View style={styles.viewToggle}>
          <TouchableOpacity
            style={[styles.toggleButton, viewMode === 'day' && styles.toggleButtonActive]}
            onPress={() => setViewMode('day')}
          >
            <Text style={[styles.toggleText, viewMode === 'day' && styles.toggleTextActive]}>
              Day
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, viewMode === 'week' && styles.toggleButtonActive]}
            onPress={() => setViewMode('week')}
          >
            <Text style={[styles.toggleText, viewMode === 'week' && styles.toggleTextActive]}>
              Week
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {viewMode === 'day' ? (
        <ScrollView>
          <Calendar
            current={selectedDate}
            onDayPress={(day: any) => setSelectedDate(day.dateString)}
            markedDates={getMarkedDates()}
            markingType="multi-dot"
            theme={{
              backgroundColor: '#0f172a',
              calendarBackground: '#0f172a',
              textSectionTitleColor: '#94a3b8',
              selectedDayBackgroundColor: '#3b82f6',
              selectedDayTextColor: '#fff',
              todayTextColor: '#3b82f6',
              dayTextColor: '#f8fafc',
              textDisabledColor: '#475569',
              monthTextColor: '#f8fafc',
              arrowColor: '#3b82f6',
            }}
          />

          <View style={styles.daySection}>
            <Text style={styles.daySectionTitle}>
              {format(new Date(selectedDate), 'EEEE, MMMM d')}
            </Text>

            {employees.map((emp) => {
              const schedule = getEmployeeSchedule(emp.id, selectedDate);
              return (
                <TouchableOpacity
                  key={emp.id}
                  style={styles.employeeScheduleCard}
                  onPress={() => openScheduleModal(emp)}
                >
                  <View style={styles.employeeScheduleInfo}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{emp.name.charAt(0).toUpperCase()}</Text>
                    </View>
                    <View>
                      <Text style={styles.employeeName}>{emp.name}</Text>
                      {schedule ? (
                        <View style={styles.scheduleDetails}>
                          <View
                            style={[
                              styles.statusDot,
                              { backgroundColor: getStatusColor(schedule.status) },
                            ]}
                          />
                          <Text style={styles.scheduleText}>
                            {schedule.work_location || getStatusLabel(schedule.status)}
                          </Text>
                        </View>
                      ) : (
                        <Text style={styles.noScheduleText}>No schedule set</Text>
                      )}
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#64748b" />
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        renderWeekView()
      )}

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedEmployee?.name} - {format(new Date(selectedDate), 'MMM d')}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Status</Text>
              <View style={styles.statusOptions}>
                {STATUS_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.statusOption,
                      formData.status === option.value && {
                        backgroundColor: option.color + '30',
                        borderColor: option.color,
                      },
                    ]}
                    onPress={() => setFormData({ ...formData, status: option.value })}
                  >
                    <View style={[styles.statusOptionDot, { backgroundColor: option.color }]} />
                    <Text
                      style={[
                        styles.statusOptionText,
                        formData.status === option.value && { color: option.color },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {formData.status === 'working' && (
                <>
                  <Text style={styles.inputLabel}>Work Location</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter work location/project"
                    placeholderTextColor="#64748b"
                    value={formData.work_location}
                    onChangeText={(text) => setFormData({ ...formData, work_location: text })}
                  />
                </>
              )}

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Additional notes"
                placeholderTextColor="#64748b"
                value={formData.notes}
                onChangeText={(text) => setFormData({ ...formData, notes: text })}
                multiline
                numberOfLines={3}
              />
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={handleSaveSchedule}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>Save Schedule</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 4,
  },
  toggleButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  toggleButtonActive: {
    backgroundColor: '#3b82f6',
  },
  toggleText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: '#fff',
  },
  daySection: {
    padding: 20,
  },
  daySectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
    marginBottom: 16,
  },
  employeeScheduleCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  employeeScheduleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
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
  employeeName: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '500',
  },
  scheduleDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  scheduleText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  noScheduleText: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 4,
  },
  weekView: {
    flex: 1,
  },
  weekRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  weekNameCell: {
    width: 100,
    padding: 12,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
  },
  weekHeaderText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '500',
  },
  weekDayCell: {
    width: 80,
    padding: 12,
    alignItems: 'center',
    backgroundColor: '#1e293b',
  },
  weekDayName: {
    color: '#94a3b8',
    fontSize: 12,
  },
  weekDayNumber: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '600',
  },
  weekEmployeeName: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '500',
  },
  weekScheduleCell: {
    width: 80,
    height: 60,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: '#334155',
  },
  weekScheduleContent: {
    alignItems: 'center',
    gap: 4,
  },
  weekStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  weekScheduleText: {
    color: '#94a3b8',
    fontSize: 10,
    textAlign: 'center',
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
    maxHeight: '80%',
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
  statusOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 6,
  },
  statusOptionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusOptionText: {
    color: '#94a3b8',
    fontSize: 13,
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
