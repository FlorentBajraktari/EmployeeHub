import React, { useState, useCallback } from 'react';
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
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Calendar } from 'react-native-calendars';
import { format, startOfWeek, addDays } from 'date-fns';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

interface TeamMember {
  id: string;
  name: string;
  profile_photo: string | null;
}

interface Schedule {
  id: string;
  user_id: string;
  user_name: string;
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
  const { user, isAdmin } = useAuth();
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [formData, setFormData] = useState({
    status: 'working',
    work_location: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');

  const fetchData = async () => {
    try {
      const [teamRes, schedRes] = await Promise.all([
        api.get('/team'),
        api.get('/schedules', {
          params: {
            start_date: format(startOfWeek(new Date(selectedDate)), 'yyyy-MM-dd'),
            end_date: format(addDays(startOfWeek(new Date(selectedDate)), 6), 'yyyy-MM-dd'),
          },
        }),
      ]);
      setTeam(teamRes.data);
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

  const getMemberSchedule = (memberId: string, date: string) => {
    return schedules.find((s) => s.user_id === memberId && s.date === date);
  };

  const openScheduleModal = (member: TeamMember) => {
    // Only admin can edit others, everyone can edit self
    if (!isAdmin && member.id !== user?.id) return;
    
    setSelectedMember(member);
    const existingSchedule = getMemberSchedule(member.id, selectedDate);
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
    if (!selectedMember) return;
    setSaving(true);
    try {
      await api.post('/schedules', {
        user_id: selectedMember.id,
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

          {team.map((member) => {
            const schedule = getMemberSchedule(member.id, selectedDate);
            const canEdit = isAdmin || member.id === user?.id;
            return (
              <TouchableOpacity
                key={member.id}
                style={styles.memberScheduleCard}
                onPress={() => openScheduleModal(member)}
                disabled={!canEdit}
              >
                <View style={styles.memberScheduleInfo}>
                  {member.profile_photo ? (
                    <Image source={{ uri: member.profile_photo }} style={styles.avatar} />
                  ) : (
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{member.name.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}
                  <View>
                    <Text style={styles.memberName}>{member.name}</Text>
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
                {canEdit && <Ionicons name="chevron-forward" size={20} color="#64748b" />}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedMember?.name} - {format(new Date(selectedDate), 'MMM d')}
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
  memberScheduleCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  memberScheduleInfo: {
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
    overflow: 'hidden',
  },
  avatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  memberName: {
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
