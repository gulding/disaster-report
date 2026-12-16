import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { useNotifications } from '../context/NotificationsContext';
import { getCategory } from '../constants/Categories';
import { formatRelativeTimeBs, type ResolvedNotification } from '../lib/notifications';
import CategoryIcon from './CategoryIcon';

type FilterTab = 'all' | 'unread' | 'mine';

export default function NotificationSidebar() {
  const Colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = getStyles(Colors);
  const {
    notifications,
    readIds,
    unreadCount,
    loading,
    isOpen,
    closeSidebar,
    markAsRead,
    markAllAsRead,
    refresh,
  } = useNotifications();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [modalVisible, setModalVisible] = useState(false);

  const screenWidth = Dimensions.get('window').width;
  const drawerWidth = Math.min(380, Math.round(screenWidth * 0.86));

  const slideX = useRef(new Animated.Value(drawerWidth)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const useNativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    if (isOpen) {
      setModalVisible(true);
      slideX.setValue(drawerWidth);
      Animated.parallel([
        Animated.timing(slideX, {
          toValue: 0,
          duration: 240,
          useNativeDriver,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver,
        }),
      ]).start();
    } else if (modalVisible) {
      Animated.parallel([
        Animated.timing(slideX, {
          toValue: drawerWidth,
          duration: 200,
          useNativeDriver,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setModalVisible(false);
        }
      });
    }
  }, [isOpen, modalVisible, drawerWidth, slideX, backdropOpacity, useNativeDriver]);

  const hasOwnNotifications = useMemo(
    () => notifications.some((n) => n.isOwnReport),
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !readIds.has(n.id));
    }
    if (filter === 'mine') {
      return notifications.filter((n) => n.isOwnReport);
    }
    return notifications;
  }, [notifications, readIds, filter]);

  const handleOpenReport = (item: ResolvedNotification) => {
    markAsRead(item.id);
    closeSidebar();
    router.push(`/report/${item.reportId}`);
  };

  if (!modalVisible) return null;

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={closeSidebar}
    >
      <View style={styles.root}>
        {/* Dimmed Backdrop */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={styles.backdropPress} onPress={closeSidebar} />
        </Animated.View>

        {/* Right-Side Slide-in Bento Sheet */}
        <Animated.View
          style={[
            styles.sheet,
            {
              width: drawerWidth,
              paddingTop: Math.max(insets.top, 14),
              paddingBottom: Math.max(insets.bottom, 16),
              transform: [{ translateX: slideX }],
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTopRow}>
              <View style={styles.headerTitleGroup}>
                <View style={styles.bellBadge}>
                  <Ionicons name="notifications" size={18} color={Colors.primary} />
                </View>
                <View style={styles.headerTitleTextWrap}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>Obavještenja</Text>
                    {unreadCount > 0 && (
                      <View style={styles.unreadPill}>
                        <Text style={styles.unreadPillText}>{unreadCount}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.subtitle}>Automatski prikaz riješenih prijava</Text>
                </View>
              </View>

              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={() => void refresh()}
                  style={styles.iconBtn}
                  accessibilityLabel="Osvježi obavještenja"
                >
                  <Ionicons name="refresh" size={18} color={Colors.text} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={closeSidebar}
                  style={styles.iconBtn}
                  accessibilityLabel="Zatvori obavještenja"
                >
                  <Ionicons name="close" size={20} color={Colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Filter Chips + Mark All Read */}
            <View style={styles.toolbar}>
              <View style={styles.chipsRow}>
                <TouchableOpacity
                  onPress={() => setFilter('all')}
                  style={[styles.chip, filter === 'all' && styles.chipActive]}
                >
                  <Text style={[styles.chipText, filter === 'all' && styles.chipTextActive]}>
                    Sve ({notifications.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setFilter('unread')}
                  style={[styles.chip, filter === 'unread' && styles.chipActive]}
                >
                  <Text style={[styles.chipText, filter === 'unread' && styles.chipTextActive]}>
                    Novo ({unreadCount})
                  </Text>
                </TouchableOpacity>
                {hasOwnNotifications && (
                  <TouchableOpacity
                    onPress={() => setFilter('mine')}
                    style={[styles.chip, filter === 'mine' && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, filter === 'mine' && styles.chipTextActive]}>
                      Moje
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {unreadCount > 0 && (
                <TouchableOpacity onPress={markAllAsRead} style={styles.markAllBtn}>
                  <Ionicons name="checkmark-done" size={15} color={Colors.primary} />
                  <Text style={styles.markAllText}>Označi sve</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {loading && notifications.length === 0 ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : visibleNotifications.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconBox}>
                  <Ionicons name="checkmark-circle-outline" size={28} color={Colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>
                  {filter === 'unread' ? 'Sve ste pregledali!' : 'Još nema riješenih prijava'}
                </Text>
                <Text style={styles.emptySub}>
                  Čim nadležna služba označi prijavu kao riješenu, obavijest će se automatski
                  pojaviti ovdje.
                </Text>
              </View>
            ) : (
              visibleNotifications.map((item) => {
                const cat = getCategory(item.kategorija);
                const unread = !readIds.has(item.id);
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.85}
                    onPress={() => handleOpenReport(item)}
                    style={[styles.notifCard, unread && styles.notifCardUnread]}
                  >
                    <View style={styles.cardRow}>
                      <View style={styles.iconWrap}>
                        <CategoryIcon categoryId={item.kategorija} size="sm" />
                        {unread && <View style={styles.unreadDot} />}
                      </View>

                      <View style={styles.cardMain}>
                        <View style={styles.cardMetaRow}>
                          <View style={styles.statusBadgesRow}>
                            <View style={styles.resolvedBadge}>
                              <Ionicons name="checkmark-circle" size={12} color={Colors.primary} />
                              <Text style={styles.resolvedBadgeText}>Riješeno</Text>
                            </View>
                            {item.isOwnReport && (
                              <View style={styles.ownBadge}>
                                <Text style={styles.ownBadgeText}>Moja</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.timeText}>
                            {formatRelativeTimeBs(item.resolvedAt)}
                          </Text>
                        </View>

                        <Text style={styles.catTitle} numberOfLines={1}>
                          {cat.name}
                        </Text>
                        <Text style={styles.opisText} numberOfLines={2}>
                          {item.opis}
                        </Text>

                        {item.resolutionNote ? (
                          <View style={styles.noteBox}>
                            <Text style={styles.noteText} numberOfLines={2}>
                              Napomena: {item.resolutionNote}
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.cardFooter}>
                          <Text style={styles.instText} numberOfLines={1}>
                            {item.institution}
                          </Text>
                          {unread && (
                            <TouchableOpacity
                              onPress={(e) => {
                                e.stopPropagation();
                                markAsRead(item.id);
                              }}
                              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                              style={styles.markReadBtn}
                              accessibilityLabel="Označi kao pročitano"
                            >
                              <Ionicons name="checkmark" size={15} color={Colors.primary} />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: 'rgba(6, 20, 16, 0.5)',
    },
    backdropPress: {
      flex: 1,
    },
    sheet: {
      height: '100%',
      backgroundColor: Colors.background,
      borderTopLeftRadius: 28,
      borderBottomLeftRadius: 28,
      borderLeftWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#000',
      shadowOffset: { width: -6, height: 0 },
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 18,
      overflow: 'hidden',
    },
    header: {
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: Colors.border,
      backgroundColor: Colors.card,
      gap: 12,
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    headerTitleGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    headerTitleTextWrap: {
      flex: 1,
    },
    bellBadge: {
      width: 38,
      height: 38,
      borderRadius: 14,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      fontSize: 17,
      fontWeight: '800',
      color: Colors.text,
    },
    unreadPill: {
      minWidth: 22,
      height: 20,
      borderRadius: 999,
      paddingHorizontal: 6,
      backgroundColor: Colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    unreadPillText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '900',
    },
    subtitle: {
      fontSize: 11,
      color: Colors.textSecondary,
      marginTop: 1,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: Colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    chipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    chip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: Colors.background,
      borderWidth: 1,
      borderColor: Colors.border,
    },
    chipActive: {
      backgroundColor: Colors.primary,
      borderColor: Colors.primary,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '700',
      color: Colors.textSecondary,
    },
    chipTextActive: {
      color: Colors.primaryText,
    },
    markAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 6,
    },
    markAllText: {
      fontSize: 12,
      fontWeight: '700',
      color: Colors.primary,
    },
    list: {
      flex: 1,
    },
    listContent: {
      padding: 14,
      gap: 10,
    },
    centerBox: {
      paddingVertical: 40,
      alignItems: 'center',
    },
    emptyCard: {
      backgroundColor: Colors.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: Colors.border,
      padding: 24,
      alignItems: 'center',
      gap: 8,
    },
    emptyIconBox: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: Colors.text,
    },
    emptySub: {
      fontSize: 12,
      color: Colors.textSecondary,
      textAlign: 'center',
      lineHeight: 18,
    },
    notifCard: {
      backgroundColor: Colors.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: Colors.border,
      padding: 13,
      opacity: 0.86,
    },
    notifCardUnread: {
      opacity: 1,
      borderColor: Colors.primary,
      shadowColor: Colors.primary,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 2,
    },
    cardRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 11,
    },
    iconWrap: {
      position: 'relative',
    },
    unreadDot: {
      position: 'absolute',
      top: -2,
      right: -2,
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: Colors.accent,
      borderWidth: 2,
      borderColor: Colors.card,
    },
    cardMain: {
      flex: 1,
      gap: 4,
    },
    cardMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    statusBadgesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    resolvedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: Colors.primarySoft,
    },
    resolvedBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: Colors.primary,
    },
    ownBadge: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: Colors.accentSoft,
    },
    ownBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: Colors.accent,
    },
    timeText: {
      fontSize: 11,
      color: Colors.textSecondary,
    },
    catTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: Colors.text,
    },
    opisText: {
      fontSize: 12,
      color: Colors.textSecondary,
      lineHeight: 17,
    },
    noteBox: {
      backgroundColor: Colors.primarySoft,
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 5,
      marginTop: 2,
    },
    noteText: {
      fontSize: 11,
      fontWeight: '600',
      color: Colors.primary,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 3,
    },
    instText: {
      flex: 1,
      fontSize: 11,
      color: Colors.textSecondary,
      opacity: 0.85,
    },
    markReadBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
