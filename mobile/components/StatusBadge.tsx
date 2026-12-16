import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemeColors } from '../hooks/useThemeColors';
import { Statuses, type ReportStatus } from '../constants/Categories';

interface Props {
  status: ReportStatus;
}

export default function StatusBadge({ status }: Props) {
  const Colors = useThemeColors();
  const bgColor = Colors.status[status] || Colors.textSecondary;
  const label = Statuses[status] || status;

  return (
    <View style={[styles.badge, { backgroundColor: bgColor + '1F' }]}>
      <View style={[styles.dot, { backgroundColor: bgColor }]} />
      <Text style={[styles.text, { color: bgColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
