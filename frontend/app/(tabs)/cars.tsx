import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

interface Car {
  id: string;
  name: string;
  plate_number: string;
  assigned_to: string | null;
  assigned_to_name: string | null;
}

interface TeamMember {
  id: string;
  name: string;
}

export default function CarsScreen() {
  const { isAdmin } = useAuth();
  const [cars, setCars] = useState<Car[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [formData, setFormData] = useState({ name: '', plate_number: '', assigned_to: '' });
  const [saving, setSaving] = useState(false);
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [selectedCar, setSelectedCar] = useState<Car | null>(null);

  const fetchData = async () => {
    try {
      const [carsRes, teamRes] = await Promise.all([
        api.get('/cars'),
        api.get('/team'),
      ]);
      setCars(carsRes.data);
      setTeam(teamRes.data);
    } catch (error) {
      console.error('Error fetching cars:', error);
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

  const openAddModal = () => {
    setEditingCar(null);
    setFormData({ name: '', plate_number: '', assigned_to: '' });
    setModalVisible(true);
  };

  const openEditModal = (car: Car) => {
    setEditingCar(car);
    setFormData({
      name: car.name,
      plate_number: car.plate_number,
      assigned_to: car.assigned_to || '',
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.plate_number.trim()) {
      Alert.alert('Error', 'Name and plate number are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: formData.name,
        plate_number: formData.plate_number,
        assigned_to: formData.assigned_to || null,
      };
      if (editingCar) {
        await api.put(`/cars/${editingCar.id}`, payload);
      } else {
        await api.post('/cars', payload);
      }
      setModalVisible(false);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to save car');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (car: Car) => {
    Alert.alert('Delete Car', `Delete ${car.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/cars/${car.id}`);
            fetchData();
          } catch (error) {
            Alert.alert('Error', 'Failed to delete car');
          }
        },
      },
    ]);
  };

  const openAssignModal = (car: Car) => {
    setSelectedCar(car);
    setAssignModalVisible(true);
  };

  const handleAssign = async (userId: string | null) => {
    if (!selectedCar) return;
    try {
      await api.put(`/cars/${selectedCar.id}`, { assigned_to: userId });
      setAssignModalVisible(false);
      fetchData();
    } catch (error) {
      Alert.alert('Error', 'Failed to assign car');
    }
  };

  const renderCar = ({ item }: { item: Car }) => (
    <View style={styles.carCard}>
      <View style={styles.carIcon}>
        <Ionicons name="car" size={28} color="#3b82f6" />
      </View>
      <View style={styles.carInfo}>
        <Text style={styles.carName}>{item.name}</Text>
        <Text style={styles.carPlate}>{item.plate_number}</Text>
        <TouchableOpacity
          style={styles.assignedRow}
          onPress={() => openAssignModal(item)}
        >
          <Ionicons name="person" size={14} color="#64748b" />
          <Text style={styles.assignedText}>
            {item.assigned_to_name || 'Not assigned'}
          </Text>
          <Ionicons name="chevron-down" size={14} color="#64748b" />
        </TouchableOpacity>
      </View>
      <View style={styles.carActions}>
        <TouchableOpacity style={styles.editButton} onPress={() => openEditModal(item)}>
          <Ionicons name="pencil" size={18} color="#3b82f6" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item)}>
          <Ionicons name="trash" size={18} color="#ef4444" />
        </TouchableOpacity>
      </View>
    </View>
  );

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>Admin access required</Text>
        </View>
      </SafeAreaView>
    );
  }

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
        <Text style={styles.title}>Company Cars</Text>
        <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={cars}
        renderItem={renderCar}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="car-outline" size={64} color="#64748b" />
            <Text style={styles.emptyText}>No company cars</Text>
            <Text style={styles.emptySubtext}>Add your first car to manage fleet</Text>
          </View>
        }
      />

      {/* Add/Edit Car Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingCar ? 'Edit Car' : 'Add Car'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Car Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., VW Transporter"
                placeholderTextColor="#64748b"
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
              />

              <Text style={styles.inputLabel}>Plate Number *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., B-AB 1234"
                placeholderTextColor="#64748b"
                value={formData.plate_number}
                onChangeText={(text) => setFormData({ ...formData, plate_number: text })}
                autoCapitalize="characters"
              />
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>Save Car</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Assign Car Modal */}
      <Modal visible={assignModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign to Employee</Text>
              <TouchableOpacity onPress={() => setAssignModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.assignList}>
              <TouchableOpacity
                style={styles.assignOption}
                onPress={() => handleAssign(null)}
              >
                <View style={styles.assignAvatar}>
                  <Ionicons name="close" size={20} color="#64748b" />
                </View>
                <Text style={styles.assignName}>Unassign</Text>
              </TouchableOpacity>
              {team.map((member) => (
                <TouchableOpacity
                  key={member.id}
                  style={[
                    styles.assignOption,
                    selectedCar?.assigned_to === member.id && styles.assignOptionSelected,
                  ]}
                  onPress={() => handleAssign(member.id)}
                >
                  <View style={styles.assignAvatar}>
                    <Text style={styles.assignAvatarText}>
                      {member.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.assignName}>{member.name}</Text>
                  {selectedCar?.assigned_to === member.id && (
                    <Ionicons name="checkmark" size={20} color="#22c55e" />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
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
  errorText: {
    color: '#ef4444',
    fontSize: 16,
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
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: 20,
    paddingTop: 0,
  },
  carCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  carIcon: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#1e3a5f',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  carInfo: {
    flex: 1,
  },
  carName: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '600',
  },
  carPlate: {
    color: '#94a3b8',
    fontSize: 14,
    marginTop: 2,
  },
  assignedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    backgroundColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  assignedText: {
    color: '#94a3b8',
    fontSize: 12,
  },
  carActions: {
    flexDirection: 'row',
    gap: 8,
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1e3a5f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#7f1d1d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyText: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    color: '#64748b',
    fontSize: 14,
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
    fontSize: 20,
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
  assignList: {
    maxHeight: 400,
  },
  assignOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    gap: 12,
  },
  assignOptionSelected: {
    backgroundColor: '#1e3a5f',
  },
  assignAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignAvatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  assignName: {
    color: '#f8fafc',
    fontSize: 15,
    flex: 1,
  },
});
