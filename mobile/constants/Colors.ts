// Synchronized with DaisyUI 5 custom themes: `bih-light` & `bih-dark`
const tintColorLight = '#047857'; // Emerald 700
const tintColorDark = '#10B981'; // Emerald 500

export const Colors = {
  light: {
    primary: tintColorLight,
    secondary: '#059669',
    accent: '#0EA5E9',
    background: '#F3F4F6',
    card: '#FFFFFF',
    surfaceAlt: '#E5E7EB',
    text: '#111827',
    textSecondary: '#6B7280',
    border: '#E5E7EB',
    error: '#DC2626',
    warning: '#D97706',
    success: '#059669',
    info: '#2563EB',
    tint: tintColorLight,
    tabIconDefault: '#9CA3AF',
    tabIconSelected: tintColorLight,
  },
  dark: {
    primary: tintColorDark,
    secondary: '#059669',
    accent: '#38BDF8',
    background: '#111827',
    card: '#1F2937',
    surfaceAlt: '#374151',
    text: '#F9FAFB',
    textSecondary: '#9CA3AF',
    border: '#374151',
    error: '#F87171',
    warning: '#FBBF24',
    success: '#34D399',
    info: '#60A5FA',
    tint: tintColorDark,
    tabIconDefault: '#6B7280',
    tabIconSelected: tintColorDark,
  },

  status: {
    novo: '#F59E0B',
    u_obradi: '#3B82F6',
    rijeseno: '#10B981',
  },

  moderation: {
    pending: '#D97706',
    approved: '#10B981',
    rejected: '#EF4444',
  },
};
