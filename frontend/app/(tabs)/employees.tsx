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
  Image,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

interface TeamMember {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  profile_photo: string | null;
  role: string;
  assigned_car_info: string | null;
}

interface Invitation {
  id: string;
  email: string;
  name: string;
  position: string;
  invite_code: string;
  status: string;
}

export default function TeamScreen() {
  const { isAdmin, user } = useAuth();
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', name: '', position: 'Employee' });
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'team' | 'invitations'>('team');
  const router = useRouter();

  const fetchData = async () => {
    try {
      const [teamRes, invRes] = await Promise.all([
        api.get('/team'),
        isAdmin ? api.get('/invitations') : Promise.resolve({ data: [] }),
      ]);
      setTeam(teamRes.data);
      setInvitations(invRes.data);
    } catch (error) {
      console.error('Error fetching team:', error);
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

  const handleInvite = async () => {
    if (!inviteForm.email || !inviteForm.name) {
      Alert.alert('Error', 'Please fill in email and name');
      return;
    }
    setSaving(true);
    try {
      const response = await api.post('/invitations', inviteForm);
      setInviteModalVisible(false);
      setInviteForm({ email: '', name: '', position: 'Employee' });
      fetchData();
      
      // Show invite code
      Alert.alert(
        'Invitation Sent',
        `Share this code with ${inviteForm.name}:\n\n${response.data.invite_code}`,
        [
          { text: 'Copy Code', onPress: () => Share.share({ message: response.data.invite_code }) },
          { text: 'OK' },
        ]
      );
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to send invitation');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = (code: string) => {
    Share.share({ message: `Join our company using this code: ${code}` });
  };

  const handleDeleteInvitation = (id: string) => {
    Alert.alert('Delete Invitation', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/invitations/${id}`);
            fetchData();
          } catch (error) {
            Alert.alert('Error', 'Failed to delete invitation');
          }
        },
      },
    ]);
  };

  const handleRemoveMember = (member: TeamMember) => {
    if (member.id === user?.id) return;
    Alert.alert('Remove Member', `Remove ${member.name} from the team?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/team/${member.id}`);
            fetchData();
          } catch (error) {
            Alert.alert('Error', 'Failed to remove member');
          }
        },
      },
    ]);
  };

  const renderTeamMember = ({ item }: { item: TeamMember }) => (
    <TouchableOpacity
      style={styles.memberCard}
      onPress={() => router.push(`/member/${item.id}`)}
    >
      <View style={styles.memberInfo}>
        {item.profile_photo ? (
          <Image source={{ uri: item.profile_photo }} style={styles.avatar} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.memberDetails}>
          <View style={styles.nameRow}>
            <Text style={styles.memberName}>{item.name}</Text>
            {item.role === 'admin' && (
              <View style={styles.adminBadge}>
                <Text style={styles.adminBadgeText}>Admin</Text>
              </View>
            )}
          </View>
          <Text style={styles.memberPosition}>{item.position || 'Employee'}</Text>
          {item.assigned_car_info && (
            <View style={styles.carInfo}>
              <Ionicons name="car" size={12} color="#64748b" />
              <Text style={styles.carText}>{item.assigned_car_info}</Text>
            </View>
          )}
        </View>
      </View>
      {isAdmin && item.id !== user?.id && (
        <TouchableOpacity style={styles.removeButton} onPress={() => handleRemoveMember(item)}>
          <Ionicons name="close" size={18} color="#ef4444" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  const renderInvitation = ({ item }: { item: Invitation }) => (
    <View style={styles.inviteCard}>
      <View style={styles.inviteInfo}>
        <View style={styles.inviteAvatar}>
          <Ionicons name="mail" size={20} color="#f59e0b" />
        </View>
        <View style={styles.inviteDetails}>
          <Text style={styles.inviteName}>{item.name}</Text>
          <Text style={styles.inviteEmail}>{item.email}</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusBadge, item.status === 'accepted' ? styles.statusAccepted : styles.statusPending]}>
              <Text style={styles.statusText}>{item.status}</Text>
            </View>
          </View>
        </View>
      </View>
      <View style={styles.inviteActions}>
        {item.status === 'pending' && (
          <TouchableOpacity style={styles.copyButton} onPress={() => handleCopyCode(item.invite_code)}>
            <Ionicons name="copy" size={18} color="#3b82f6" />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteInvitation(item.id)}>
          <Ionicons name="trash" size={18} color="#ef4444" />
        </TouchableOpacity>
      </View>
    </View>
  );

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
        <Text style={styles.title}>Team</Text>
        {isAdmin && (
          <TouchableOpacity style={styles.inviteButton} onPress={() => setInviteModalVisible(true)}>
            <Ionicons name="person-add" size={20} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {isAdmin && (
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'team' && styles.tabActive]}
            onPress={() => setActiveTab('team')}
          >
            <Text style={[styles.tabText, activeTab === 'team' && styles.tabTextActive]}>
              Members ({team.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'invitations' && styles.tabActive]}
            onPress={() => setActiveTab('invitations')}
          >
            <Text style={[styles.tabText, activeTab === 'invitations' && styles.tabTextActive]}>
              Invitations ({invitations.filter(i => i.status === 'pending').length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {activeTab === 'team' ? (
        <FlatList
          data={team}
          renderItem={renderTeamMember}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={64} color="#64748b" />
              <Text style={styles.emptyText}>No team members yet</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={invitations}
          renderItem={renderInvitation}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="mail-outline" size={64} color="#64748b" />
              <Text style={styles.emptyText}>No invitations sent</Text>
            </View>
          }
        />
      )}

      {/* Invite Modal */}
      <Modal visible={inviteModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Invite Team Member</Text>
              <TouchableOpacity onPress={() => setInviteModalVisible(false)}>
                <Ionicons name="close" size={24} color="#f8fafc" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm}>
              <Text style={styles.inputLabel}>Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="Employee name"
                placeholderTextColor="#64748b"
                value={inviteForm.name}
                onChangeText={(text) => setInviteForm({ ...inviteForm, name: text })}
              />

              <Text style={styles.inputLabel}>Email *</Text>
              <TextInput
                style={styles.input}
                placeholder="employee@email.com"
                placeholderTextColor="#64748b"
                value={inviteForm.email}
                onChangeText={(text) => setInviteForm({ ...inviteForm, email: text })}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.inputLabel}>Position</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Painter, Manager"
                placeholderTextColor="#64748b"
                value={inviteForm.position}
                onChangeText={(text) => setInviteForm({ ...inviteForm, position: text })}
              />
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={handleInvite}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>Send Invitation</Text>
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
  inviteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 12,
    gap: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#3b82f6',
  },
  tabText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '500',
  },
  tabTextActive: {
    color: '#fff',
  },
  listContent: {
    padding: 20,
    paddingTop: 0,
  },
  memberCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  memberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  memberDetails: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberName: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '600',
  },
  adminBadge: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  adminBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  memberPosition: {
    color: '#94a3b8',
    fontSize: 14,
    marginTop: 2,
  },
  carInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  carText: {
    color: '#64748b',
    fontSize: 12,
  },
  removeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7f1d1d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inviteInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  inviteAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#422006',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  inviteDetails: {
    flex: 1,
  },
  inviteName: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '600',
  },
  inviteEmail: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusPending: {
    backgroundColor: '#422006',
  },
  statusAccepted: {
    backgroundColor: '#14532d',
  },
  statusText: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  inviteActions: {
    flexDirection: 'row',
    gap: 8,
  },
  copyButton: {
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
    color: '#64748b',
    fontSize: 16,
    marginTop: 16,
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
});
