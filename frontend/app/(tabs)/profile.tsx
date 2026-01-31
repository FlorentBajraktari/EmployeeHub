import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';
import { format } from 'date-fns';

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
}

interface WorkPhoto {
  id: string;
  photo: string;
  description: string | null;
  project_location: string | null;
  created_at: string;
}

const UNIT_OPTIONS = ['pieces', 'liters', 'kg', 'meters', 'rolls', 'bags', 'boxes'];

export default function ProfileScreen() {
  const { user, logout, refreshUser, updateUser, isAdmin } = useAuth();
  const router = useRouter();
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [photos, setPhotos] = useState<WorkPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'time' | 'materials' | 'photos'>('time');
  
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

  // Photo modal
  const [photoModalVisible, setPhotoModalVisible] = useState(false);
  const [photoForm, setPhotoForm] = useState({
    photo: '',
    description: '',
    project_location: '',
  });
  const [savingPhoto, setSavingPhoto] = useState(false);

  const fetchData = async () => {
    try {
      const [activeRes, materialsRes, photosRes] = await Promise.all([
        api.get('/time-entries/my-active'),
        api.get('/materials'),
        api.get('/photos'),
      ]);
      setActiveEntry(activeRes.data);
      setMaterials(materialsRes.data);
      setPhotos(photosRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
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

  const handlePickProfilePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      const photo = `data:image/jpeg;base64,${result.assets[0].base64}`;
      try {
        await api.put('/auth/me', { profile_photo: photo });
        updateUser({ profile_photo: photo } as any);
      } catch (error) {
        Alert.alert('Error', 'Failed to update profile photo');
      }
    }
  };

  const handleClockIn = async () => {
    if (!workLocation.trim()) {
      Alert.alert('Error', 'Please enter work location');
      return;
    }
    setClockingIn(true);
    try {
      const response = await api.post('/time-entries/clock-in', { work_location: workLocation });
      setActiveEntry(response.data);
      setClockInModalVisible(false);
      setWorkLocation('');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to clock in');
    } finally {
      setClockingIn(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeEntry) return;
    Alert.alert('Clock Out', 'Are you sure you want to clock out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clock Out',
        onPress: async () => {
          try {
            await api.post(`/time-entries/${activeEntry.id}/clock-out`, {});
            setActiveEntry(null);
            fetchData();
          } catch (error: any) {
            Alert.alert('Error', error.response?.data?.detail || 'Failed to clock out');
          }
        },
      },
    ]);
  };

  const handleAddMaterial = async () => {
    if (!materialForm.material_name.trim() || !materialForm.quantity) {
      Alert.alert('Error', 'Please fill in material name and quantity');
      return;
    }
    setSavingMaterial(true);
    try {
      await api.post('/materials', {
        material_name: materialForm.material_name,
        quantity: parseFloat(materialForm.quantity),
        unit: materialForm.unit,
        project_location: materialForm.project_location || null,
        notes: materialForm.notes || null,
      });
      setMaterialModalVisible(false);
      setMaterialForm({ material_name: '', quantity: '', unit: 'pieces', project_location: '', notes: '' });
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to add material');
    } finally {
      setSavingMaterial(false);
    }
  };

  const handlePickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setPhotoForm({ ...photoForm, photo: `data:image/jpeg;base64,${result.assets[0].base64}` });
    }
  };

  const handleAddPhoto = async () => {
    if (!photoForm.photo) {
      Alert.alert('Error', 'Please select a photo');
      return;
    }
    setSavingPhoto(true);
    try {
      await api.post('/photos', {
        photo: photoForm.photo,
        description: photoForm.description || null,
        project_location: photoForm.project_location || null,
      });
      setPhotoModalVisible(false);
      setPhotoForm({ photo: '', description: '', project_location: '' });
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to add photo');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleDeleteMaterial = (id: string) => {
    Alert.alert('Delete', 'Delete this material entry?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/materials/${id}`);
            fetchData();
          } catch (error) {
            Alert.alert('Error', 'Failed to delete');
          }
        },
      },
    ]);
  };

  const handleDeletePhoto = (id: string) => {
    Alert.alert('Delete', 'Delete this photo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/photos/${id}`);
            fetchData();
          } catch (error) {
            Alert.alert('Error', 'Failed to delete');
          }
        },
      },
    ]);
  };

  const handleLogout = () => {
    // Using confirm for web compatibility, Alert for native
    const doLogout = async () => {
      try {
        await logout();
        // Use setTimeout to ensure state is cleared before navigation
        setTimeout(() => {
          router.replace('/auth/login');
        }, 100);
      } catch (error) {
        console.error('Logout error:', error);
        // Force navigation even if logout fails
        router.replace('/auth/login');
      }
    };

    // Check if we're on web where Alert might not show confirmation properly
    if (typeof window !== 'undefined' && window.confirm) {
      if (window.confirm('Are you sure you want to logout?')) {
        doLogout();
      }
    } else {
      Alert.alert('Logout', 'Are you sure you want to logout?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: doLogout,
        },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>Profile</Text>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <TouchableOpacity style={styles.avatarContainer} onPress={handlePickProfilePhoto}>
            {user?.profile_photo ? (
              <Image source={{ uri: user.profile_photo }} style={styles.avatar} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.editBadge}>
              <Ionicons name="camera" size={14} color="#fff" />
            </View>
          </TouchableOpacity>
          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
          <View style={styles.infoBadges}>
            <View style={[styles.badge, styles.roleBadge]}>
              <Ionicons name="shield-checkmark" size={14} color="#3b82f6" />
              <Text style={styles.badgeText}>{user?.role === 'admin' ? 'Admin' : 'Employee'}</Text>
            </View>
            {user?.assigned_car_info && (
              <View style={[styles.badge, styles.carBadge]}>
                <Ionicons name="car" size={14} color="#22c55e" />
                <Text style={[styles.badgeText, { color: '#22c55e' }]}>{user.assigned_car_info}</Text>
              </View>
            )}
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
                <Text style={styles.clockButtonText}>Clock Out</Text>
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
                <Text style={styles.clockButtonText}>Clock In</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Tabs */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'materials' && styles.tabActive]}
            onPress={() => setActiveTab('materials')}
          >
            <Ionicons name="cube-outline" size={18} color={activeTab === 'materials' ? '#3b82f6' : '#64748b'} />
            <Text style={[styles.tabText, activeTab === 'materials' && styles.tabTextActive]}>Materials</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'photos' && styles.tabActive]}
            onPress={() => setActiveTab('photos')}
          >
            <Ionicons name="images-outline" size={18} color={activeTab === 'photos' ? '#3b82f6' : '#64748b'} />
            <Text style={[styles.tabText, activeTab === 'photos' && styles.tabTextActive]}>Work Photos</Text>
          </TouchableOpacity>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {activeTab === 'materials' ? (
            <>
              <TouchableOpacity style={styles.addButton} onPress={() => setMaterialModalVisible(true)}>
                <Ionicons name="add" size={20} color="#fff" />
                <Text style={styles.addButtonText}>Add Material Used</Text>
              </TouchableOpacity>
              {materials.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="cube-outline" size={32} color="#64748b" />
                  <Text style={styles.emptyText}>No materials recorded</Text>
                </View>
              ) : (
                materials.slice(0, 10).map((m) => (
                  <View key={m.id} style={styles.materialCard}>
                    <View style={styles.materialIcon}>
                      <Ionicons name="cube" size={20} color="#f59e0b" />
                    </View>
                    <View style={styles.materialInfo}>
                      <Text style={styles.materialName}>{m.material_name}</Text>
                      <Text style={styles.materialDetails}>
                        {format(new Date(m.date_used), 'MMM d')}
                        {m.project_location && ` • ${m.project_location}`}
                      </Text>
                    </View>
                    <Text style={styles.materialQuantity}>{m.quantity} {m.unit}</Text>
                    <TouchableOpacity onPress={() => handleDeleteMaterial(m.id)}>
                      <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </>
          ) : (
            <>
              <TouchableOpacity style={styles.addButton} onPress={() => setPhotoModalVisible(true)}>
                <Ionicons name="camera" size={20} color="#fff" />
                <Text style={styles.addButtonText}>Add Work Photo</Text>
              </TouchableOpacity>
              {photos.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="images-outline" size={32} color="#64748b" />
                  <Text style={styles.emptyText}>No work photos</Text>
                </View>
              ) : (
                <View style={styles.photoGrid}>
                  {photos.map((p) => (
                    <TouchableOpacity key={p.id} style={styles.photoCard} onPress={() => handleDeletePhoto(p.id)}>
                      <Image source={{ uri: p.photo }} style={styles.photoImage} />
                      {p.description && <Text style={styles.photoDesc} numberOfLines={1}>{p.description}</Text>}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#ef4444" />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Clock In Modal */}
      <Modal visible={clockInModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Clock In</Text>
              <TouchableOpacity onPress={() => setClockInModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Work Location / Project *</Text>
              <TextInput
                style={styles.input}
                placeholder="Where are you working today?"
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
              {clockingIn ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Clock In</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Material Modal */}
      <Modal visible={materialModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Material</Text>
              <TouchableOpacity onPress={() => setMaterialModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Material Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Wall Paint, Brush"
                placeholderTextColor="#64748b"
                value={materialForm.material_name}
                onChangeText={(t) => setMaterialForm({ ...materialForm, material_name: t })}
              />
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Quantity *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    placeholderTextColor="#64748b"
                    value={materialForm.quantity}
                    onChangeText={(t) => setMaterialForm({ ...materialForm, quantity: t })}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.inputLabel}>Unit</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {UNIT_OPTIONS.map((u) => (
                      <TouchableOpacity
                        key={u}
                        style={[styles.unitOption, materialForm.unit === u && styles.unitOptionActive]}
                        onPress={() => setMaterialForm({ ...materialForm, unit: u })}
                      >
                        <Text style={[styles.unitText, materialForm.unit === u && styles.unitTextActive]}>{u}</Text>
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
                onChangeText={(t) => setMaterialForm({ ...materialForm, project_location: t })}
              />
            </ScrollView>
            <TouchableOpacity
              style={[styles.saveButton, savingMaterial && styles.saveButtonDisabled]}
              onPress={handleAddMaterial}
              disabled={savingMaterial}
            >
              {savingMaterial ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Add Material</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Photo Modal */}
      <Modal visible={photoModalVisible} animationType="slide" transparent>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Work Photo</Text>
              <TouchableOpacity onPress={() => setPhotoModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalForm}>
              <TouchableOpacity style={styles.photoPickButton} onPress={handlePickPhoto}>
                {photoForm.photo ? (
                  <Image source={{ uri: photoForm.photo }} style={styles.photoPreview} />
                ) : (
                  <>
                    <Ionicons name="camera" size={32} color="#64748b" />
                    <Text style={styles.photoPickText}>Select Photo</Text>
                  </>
                )}
              </TouchableOpacity>
              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={styles.input}
                placeholder="What does this show?"
                placeholderTextColor="#64748b"
                value={photoForm.description}
                onChangeText={(t) => setPhotoForm({ ...photoForm, description: t })}
              />
              <Text style={styles.inputLabel}>Project Location</Text>
              <TextInput
                style={styles.input}
                placeholder="Where was this taken?"
                placeholderTextColor="#64748b"
                value={photoForm.project_location}
                onChangeText={(t) => setPhotoForm({ ...photoForm, project_location: t })}
              />
            </View>
            <TouchableOpacity
              style={[styles.saveButton, savingPhoto && styles.saveButtonDisabled]}
              onPress={handleAddPhoto}
              disabled={savingPhoto}
            >
              {savingPhoto ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Upload Photo</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingHorizontal: 20, paddingVertical: 16 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#f8fafc' },
  profileCard: { backgroundColor: '#1e293b', margin: 20, borderRadius: 16, padding: 20, alignItems: 'center' },
  avatarContainer: { position: 'relative' },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarText: { color: '#fff', fontSize: 32, fontWeight: 'bold' },
  editBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#3b82f6', width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#1e293b' },
  userName: { color: '#f8fafc', fontSize: 22, fontWeight: '600', marginTop: 12 },
  userEmail: { color: '#64748b', fontSize: 14, marginTop: 4 },
  infoBadges: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, gap: 6 },
  roleBadge: { backgroundColor: '#1e3a5f' },
  carBadge: { backgroundColor: '#14532d' },
  badgeText: { color: '#3b82f6', fontSize: 13, fontWeight: '500' },
  clockCard: { backgroundColor: '#1e293b', marginHorizontal: 20, borderRadius: 16, padding: 16, marginBottom: 16 },
  clockStatus: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  clockStatusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#22c55e' },
  clockStatusText: { color: '#f8fafc', fontSize: 16, fontWeight: '500' },
  clockLocation: { color: '#94a3b8', fontSize: 14 },
  clockTime: { color: '#64748b', fontSize: 13, marginTop: 4, marginBottom: 12 },
  clockInButton: { backgroundColor: '#22c55e', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 12, gap: 8, marginTop: 8 },
  clockOutButton: { backgroundColor: '#ef4444', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 12, gap: 8 },
  clockButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  tabBar: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 16, gap: 12 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, backgroundColor: '#1e293b', borderRadius: 12, gap: 6 },
  tabActive: { backgroundColor: '#1e3a5f' },
  tabText: { color: '#64748b', fontSize: 14, fontWeight: '500' },
  tabTextActive: { color: '#3b82f6' },
  content: { paddingHorizontal: 20 },
  addButton: { backgroundColor: '#3b82f6', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 12, gap: 8, marginBottom: 16 },
  addButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  emptyCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 32, alignItems: 'center', gap: 8 },
  emptyText: { color: '#64748b', fontSize: 14 },
  materialCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center' },
  materialIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#422006', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  materialInfo: { flex: 1 },
  materialName: { color: '#f8fafc', fontSize: 14, fontWeight: '500' },
  materialDetails: { color: '#64748b', fontSize: 12, marginTop: 2 },
  materialQuantity: { color: '#f59e0b', fontSize: 14, fontWeight: '600', marginRight: 12 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  photoCard: { width: '47%', backgroundColor: '#1e293b', borderRadius: 12, overflow: 'hidden' },
  photoImage: { width: '100%', height: 120 },
  photoDesc: { color: '#94a3b8', fontSize: 12, padding: 8 },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, marginTop: 24 },
  logoutText: { color: '#ef4444', fontSize: 16, fontWeight: '500' },
  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1e293b', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#334155' },
  modalTitle: { fontSize: 18, fontWeight: '600', color: '#f8fafc' },
  modalForm: { padding: 20 },
  inputLabel: { color: '#94a3b8', fontSize: 14, marginBottom: 8 },
  input: { backgroundColor: '#0f172a', borderRadius: 12, padding: 16, color: '#f8fafc', fontSize: 16, marginBottom: 16, borderWidth: 1, borderColor: '#334155' },
  row: { flexDirection: 'row' },
  unitOption: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0f172a', marginRight: 8, borderWidth: 1, borderColor: '#334155' },
  unitOptionActive: { backgroundColor: '#f59e0b', borderColor: '#f59e0b' },
  unitText: { color: '#94a3b8', fontSize: 13 },
  unitTextActive: { color: '#fff' },
  photoPickButton: { width: '100%', height: 150, backgroundColor: '#0f172a', borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#334155', borderStyle: 'dashed', marginBottom: 16, overflow: 'hidden' },
  photoPreview: { width: '100%', height: '100%' },
  photoPickText: { color: '#64748b', fontSize: 14, marginTop: 8 },
  saveButton: { backgroundColor: '#3b82f6', margin: 20, padding: 16, borderRadius: 12, alignItems: 'center' },
  saveButtonDisabled: { opacity: 0.7 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
