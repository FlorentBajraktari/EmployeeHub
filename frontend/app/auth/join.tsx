import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';

export default function JoinScreen() {
  const [inviteCode, setInviteCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<any>(null);
  const { acceptInvitation } = useAuth();
  const router = useRouter();

  const checkInviteCode = async () => {
    if (!inviteCode.trim()) {
      Alert.alert('Error', 'Please enter invitation code');
      return;
    }
    setChecking(true);
    try {
      const response = await api.get(`/invitations/check/${inviteCode}`);
      setInviteInfo(response.data);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Invalid invitation code');
    } finally {
      setChecking(false);
    }
  };

  const handleJoin = async () => {
    if (!password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      await acceptInvitation(inviteCode, password);
      router.replace('/');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to join');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#f8fafc" />
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={styles.iconContainer}>
              <Ionicons name="mail-open" size={40} color="#3b82f6" />
            </View>
            <Text style={styles.title}>Join Company</Text>
            <Text style={styles.subtitle}>Enter your invitation code to join</Text>
          </View>

          {!inviteInfo ? (
            <View style={styles.form}>
              <View style={styles.inputContainer}>
                <Ionicons name="key-outline" size={20} color="#64748b" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Invitation Code"
                  placeholderTextColor="#64748b"
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  autoCapitalize="none"
                />
              </View>

              <TouchableOpacity
                style={[styles.button, checking && styles.buttonDisabled]}
                onPress={checkInviteCode}
                disabled={checking}
              >
                {checking ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Verify Code</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.inviteCard}>
                <View style={styles.inviteRow}>
                  <Text style={styles.inviteLabel}>Company</Text>
                  <Text style={styles.inviteValue}>{inviteInfo.company_name}</Text>
                </View>
                <View style={styles.inviteRow}>
                  <Text style={styles.inviteLabel}>Your Name</Text>
                  <Text style={styles.inviteValue}>{inviteInfo.name}</Text>
                </View>
                <View style={styles.inviteRow}>
                  <Text style={styles.inviteLabel}>Email</Text>
                  <Text style={styles.inviteValue}>{inviteInfo.email}</Text>
                </View>
                <View style={styles.inviteRow}>
                  <Text style={styles.inviteLabel}>Position</Text>
                  <Text style={styles.inviteValue}>{inviteInfo.position}</Text>
                </View>
              </View>

              <Text style={styles.sectionTitle}>Create Your Password</Text>

              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color="#64748b" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="#64748b"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={20}
                    color="#64748b"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color="#64748b" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm Password"
                  placeholderTextColor="#64748b"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                />
              </View>

              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleJoin}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Join Company</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.changeCodeButton}
                onPress={() => setInviteInfo(null)}
              >
                <Text style={styles.changeCodeText}>Use Different Code</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#64748b',
  },
  form: {
    gap: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
    borderWidth: 1,
    borderColor: '#334155',
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: '#f8fafc',
    fontSize: 16,
  },
  button: {
    backgroundColor: '#3b82f6',
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  inviteCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  inviteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  inviteLabel: {
    color: '#64748b',
    fontSize: 14,
  },
  inviteValue: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '500',
  },
  sectionTitle: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 8,
  },
  changeCodeButton: {
    alignItems: 'center',
    marginTop: 8,
  },
  changeCodeText: {
    color: '#64748b',
    fontSize: 14,
  },
});
