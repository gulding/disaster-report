import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import type { ReportStatus } from '../constants/Categories';

const STEPS: { id: ReportStatus; label: string }[] = [
  { id: 'novo', label: 'Novo' },
  { id: 'u_obradi', label: 'U obradi' },
  { id: 'rijeseno', label: 'Riješeno' },
];

export default function StatusStepper({ status }: { status: ReportStatus }) {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const activeIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.id === status)
  );

  return (
    <View style={styles.wrapper}>
      {STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        const isCurrent = idx === activeIdx;
        return (
          <React.Fragment key={step.id}>
            <View style={styles.stepItem}>
              <View
                style={[
                  styles.dot,
                  done ? styles.dotActive : styles.dotInactive,
                  isCurrent && styles.dotCurrent,
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={13} color={Colors.primaryText} />
                ) : (
                  <Text style={styles.dotNum}>{idx + 1}</Text>
                )}
              </View>
              <Text
                style={[
                  styles.label,
                  done ? styles.labelActive : styles.labelInactive,
                ]}
              >
                {step.label}
              </Text>
            </View>
            {idx < STEPS.length - 1 && (
              <View
                style={[
                  styles.connector,
                  idx < activeIdx ? styles.connectorActive : styles.connectorInactive,
                ]}
              />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: Colors.surfaceAlt,
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    stepItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dot: {
      width: 22,
      height: 22,
      borderRadius: 11,
      justifyContent: 'center',
      alignItems: 'center',
    },
    dotActive: {
      backgroundColor: Colors.primary,
    },
    dotCurrent: {
      shadowColor: Colors.primary,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.35,
      shadowRadius: 4,
      elevation: 3,
    },
    dotInactive: {
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
    },
    dotNum: {
      fontSize: 11,
      fontWeight: '700',
      color: Colors.textSecondary,
    },
    label: {
      fontSize: 12,
      fontWeight: '700',
    },
    labelActive: {
      color: Colors.text,
    },
    labelInactive: {
      color: Colors.textSecondary,
      fontWeight: '500',
    },
    connector: {
      flex: 1,
      height: 2.5,
      marginHorizontal: 8,
      borderRadius: 2,
    },
    connectorActive: {
      backgroundColor: Colors.primary,
    },
    connectorInactive: {
      backgroundColor: Colors.border,
    },
  });
