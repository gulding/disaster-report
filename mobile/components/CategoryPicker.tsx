import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Categories } from '../constants/Categories';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import CategoryIcon from './CategoryIcon';

interface Props {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function CategoryPicker({ selectedId, onSelect }: Props) {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Šta želite prijaviti?</Text>
      <Text style={styles.subtitle}>Odaberite kategoriju problema u vašoj okolini</Text>
      <View style={styles.grid}>
        {Categories.map((cat) => {
          const selected = selectedId === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              activeOpacity={0.82}
              style={[
                styles.card,
                selected && styles.cardSelected,
              ]}
              onPress={() => onSelect(cat.id)}
            >
              <CategoryIcon categoryId={cat.id} size="md" />
              <Text
                style={[styles.name, selected && styles.nameSelected]}
                numberOfLines={2}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginVertical: 6,
    },
    title: {
      fontSize: 18,
      fontWeight: '800',
      color: Colors.text,
      letterSpacing: -0.2,
    },
    subtitle: {
      fontSize: 13,
      color: Colors.textSecondary,
      marginTop: 2,
      marginBottom: 14,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 12,
    },
    card: {
      width: '48.2%',
      backgroundColor: Colors.card,
      borderRadius: 22,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderWidth: 1.5,
      borderColor: Colors.border,
      shadowColor: '#0B1F18',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 2,
    },
    cardSelected: {
      backgroundColor: Colors.primarySoft,
      borderColor: Colors.primary,
    },
    name: {
      fontSize: 13,
      fontWeight: '600',
      color: Colors.text,
      flex: 1,
      lineHeight: 17,
    },
    nameSelected: {
      fontWeight: '800',
      color: Colors.primary,
    },
  });
