import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subWeeks, subMonths, addWeeks, addMonths } from 'date-fns';
import { api } from '../../src/services/api';

interface HourReport {
  employee_id: string;
  employee_name: string;
  total_hours: number;
  total_days_worked: number;
  entries: any[];
}

interface MaterialSummary {
  material_name: string;
  unit: string;
  total_quantity: number;
  usage_count: number;
}

export default function ReportsScreen() {
  const [reportType, setReportType] = useState<'weekly' | 'monthly'>('weekly');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [hoursReport, setHoursReport] = useState<HourReport[]>([]);
  const [materialsSummary, setMaterialsSummary] = useState<MaterialSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'hours' | 'materials'>('hours');

  const getDateRange = () => {
    if (reportType === 'weekly') {
      return {
        start: format(startOfWeek(currentDate), 'yyyy-MM-dd'),
        end: format(endOfWeek(currentDate), 'yyyy-MM-dd'),
        label: `Week of ${format(startOfWeek(currentDate), 'MMM d')} - ${format(endOfWeek(currentDate), 'MMM d, yyyy')}`,
      };
    } else {
      return {
        start: format(startOfMonth(currentDate), 'yyyy-MM-dd'),
        end: format(endOfMonth(currentDate), 'yyyy-MM-dd'),
        label: format(currentDate, 'MMMM yyyy'),
      };
    }
  };

  const fetchReports = async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();
      const [hoursRes, materialsRes] = await Promise.all([
        api.get('/reports/hours', { params: { start_date: start, end_date: end } }),
        api.get('/reports/materials', { params: { start_date: start, end_date: end } }),
      ]);
      setHoursReport(hoursRes.data);
      setMaterialsSummary(materialsRes.data.materials || []);
    } catch (error) {
      console.error('Error fetching reports:', error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [currentDate, reportType])
  );

  const navigatePeriod = (direction: 'prev' | 'next') => {
    if (reportType === 'weekly') {
      setCurrentDate(direction === 'prev' ? subWeeks(currentDate, 1) : addWeeks(currentDate, 1));
    } else {
      setCurrentDate(direction === 'prev' ? subMonths(currentDate, 1) : addMonths(currentDate, 1));
    }
  };

  const totalHours = hoursReport.reduce((sum, r) => sum + r.total_hours, 0);
  const totalDays = hoursReport.reduce((sum, r) => sum + r.total_days_worked, 0);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Reports</Text>
        <View style={styles.reportTypeToggle}>
          <TouchableOpacity
            style={[styles.toggleButton, reportType === 'weekly' && styles.toggleButtonActive]}
            onPress={() => setReportType('weekly')}
          >
            <Text style={[styles.toggleText, reportType === 'weekly' && styles.toggleTextActive]}>
              Weekly
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, reportType === 'monthly' && styles.toggleButtonActive]}
            onPress={() => setReportType('monthly')}
          >
            <Text style={[styles.toggleText, reportType === 'monthly' && styles.toggleTextActive]}>
              Monthly
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.periodSelector}>
        <TouchableOpacity style={styles.navButton} onPress={() => navigatePeriod('prev')}>
          <Ionicons name="chevron-back" size={24} color="#f8fafc" />
        </TouchableOpacity>
        <Text style={styles.periodText}>{getDateRange().label}</Text>
        <TouchableOpacity style={styles.navButton} onPress={() => navigatePeriod('next')}>
          <Ionicons name="chevron-forward" size={24} color="#f8fafc" />
        </TouchableOpacity>
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'hours' && styles.tabActive]}
          onPress={() => setActiveTab('hours')}
        >
          <Ionicons
            name="time-outline"
            size={20}
            color={activeTab === 'hours' ? '#3b82f6' : '#64748b'}
          />
          <Text style={[styles.tabText, activeTab === 'hours' && styles.tabTextActive]}>
            Hours
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'materials' && styles.tabActive]}
          onPress={() => setActiveTab('materials')}
        >
          <Ionicons
            name="cube-outline"
            size={20}
            color={activeTab === 'materials' ? '#3b82f6' : '#64748b'}
          />
          <Text style={[styles.tabText, activeTab === 'materials' && styles.tabTextActive]}>
            Materials
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : (
        <ScrollView style={styles.content}>
          {activeTab === 'hours' ? (
            <>
              {/* Summary Cards */}
              <View style={styles.summaryRow}>
                <View style={[styles.summaryCard, { backgroundColor: '#1e3a5f' }]}>
                  <Ionicons name="time" size={24} color="#3b82f6" />
                  <Text style={styles.summaryNumber}>{totalHours.toFixed(1)}</Text>
                  <Text style={styles.summaryLabel}>Total Hours</Text>
                </View>
                <View style={[styles.summaryCard, { backgroundColor: '#1e3b2f' }]}>
                  <Ionicons name="calendar" size={24} color="#22c55e" />
                  <Text style={styles.summaryNumber}>{totalDays}</Text>
                  <Text style={styles.summaryLabel}>Days Worked</Text>
                </View>
              </View>

              {/* Employee Hours */}
              <Text style={styles.sectionTitle}>Hours by Employee</Text>
              {hoursReport.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="document-outline" size={32} color="#64748b" />
                  <Text style={styles.emptyText}>No time entries for this period</Text>
                </View>
              ) : (
                hoursReport.map((report) => (
                  <View key={report.employee_id} style={styles.reportCard}>
                    <View style={styles.reportHeader}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {report.employee_name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.reportInfo}>
                        <Text style={styles.reportName}>{report.employee_name}</Text>
                        <Text style={styles.reportDays}>
                          {report.total_days_worked} days worked
                        </Text>
                      </View>
                      <View style={styles.reportHours}>
                        <Text style={styles.hoursNumber}>{report.total_hours.toFixed(1)}</Text>
                        <Text style={styles.hoursLabel}>hours</Text>
                      </View>
                    </View>
                    <View style={styles.progressBar}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.min((report.total_hours / 40) * 100, 100)}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))
              )}
            </>
          ) : (
            <>
              {/* Materials Summary */}
              <Text style={styles.sectionTitle}>Materials Used</Text>
              {materialsSummary.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="cube-outline" size={32} color="#64748b" />
                  <Text style={styles.emptyText}>No materials recorded for this period</Text>
                </View>
              ) : (
                materialsSummary.map((material, index) => (
                  <View key={index} style={styles.materialCard}>
                    <View style={styles.materialIcon}>
                      <Ionicons name="cube" size={24} color="#f59e0b" />
                    </View>
                    <View style={styles.materialInfo}>
                      <Text style={styles.materialName}>{material.material_name}</Text>
                      <Text style={styles.materialUsage}>
                        Used {material.usage_count} time{material.usage_count !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <View style={styles.materialQuantity}>
                      <Text style={styles.quantityNumber}>
                        {material.total_quantity.toFixed(1)}
                      </Text>
                      <Text style={styles.quantityUnit}>{material.unit}</Text>
                    </View>
                  </View>
                ))
              )}
            </>
          )}
          <View style={{ height: 24 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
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
  reportTypeToggle: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 4,
  },
  toggleButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  toggleButtonActive: {
    backgroundColor: '#3b82f6',
  },
  toggleText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: '#fff',
  },
  periodSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodText: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '500',
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 20,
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
    gap: 8,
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
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  summaryCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    gap: 8,
  },
  summaryNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#94a3b8',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
    marginBottom: 12,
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
  reportCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  reportInfo: {
    flex: 1,
  },
  reportName: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '500',
  },
  reportDays: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  reportHours: {
    alignItems: 'flex-end',
  },
  hoursNumber: {
    color: '#3b82f6',
    fontSize: 20,
    fontWeight: 'bold',
  },
  hoursLabel: {
    color: '#64748b',
    fontSize: 12,
  },
  progressBar: {
    height: 6,
    backgroundColor: '#334155',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 3,
  },
  materialCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  materialIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#422006',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  materialInfo: {
    flex: 1,
  },
  materialName: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '500',
  },
  materialUsage: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  materialQuantity: {
    alignItems: 'flex-end',
  },
  quantityNumber: {
    color: '#f59e0b',
    fontSize: 20,
    fontWeight: 'bold',
  },
  quantityUnit: {
    color: '#64748b',
    fontSize: 12,
  },
});
