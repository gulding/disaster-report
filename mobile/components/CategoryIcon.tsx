import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCategory } from '../constants/Categories';

interface Props {
  categoryId: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  sm: { box: 32, radius: 11, icon: 17 },
  md: { box: 42, radius: 14, icon: 22 },
  lg: { box: 52, radius: 17, icon: 26 },
};

export default function CategoryIcon({ categoryId, size = 'md' }: Props) {
  const cat = getCategory(categoryId);
  const dims = SIZE_MAP[size];

  return (
    <View
      style={[
        styles.container,
        {
          width: dims.box,
          height: dims.box,
          borderRadius: dims.radius,
          backgroundColor: cat.color + '1E',
        },
      ]}
    >
      <Ionicons name={cat.ionicon} size={dims.icon} color={cat.color} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
