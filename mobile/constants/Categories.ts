import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type ReportCategoryId =
  | 'rupa'
  | 'pozar'
  | 'poplava'
  | 'zemljotres'
  | 'kliziste'
  | 'infrastruktura';

export type ReportPriorityId = 'nizak' | 'srednji' | 'visok' | 'kritican';
export type ReportStatus = 'novo' | 'u_obradi' | 'rijeseno';
export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export interface Category {
  id: ReportCategoryId;
  name: string;
  shortName: string;
  icon: string;
  ionicon: IoniconName;
  color: string;
  institution: string;
}

export interface Report {
  id: string;
  user_id?: string | null;
  kategorija: ReportCategoryId;
  opis: string;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  prioritet: ReportPriorityId;
  moderation_status?: ModerationStatus;
  nadlezna_institucija?: string | null;
  adresa?: string | null;
  opcina?: string | null;
  confirmations_count?: number | null;
  photos: string[] | null;
  created_at: string;
  updated_at?: string | null;
}

export interface StatusHistoryEntry {
  id: string;
  report_id: string;
  old_status: string | null;
  new_status: string;
  komentar: string | null;
  changed_at: string;
}

export const Categories: Category[] = [
  {
    id: 'rupa',
    name: 'Rupe na cestama',
    shortName: 'Rupe',
    icon: '🕳️',
    ionicon: 'warning-outline',
    color: '#EA580C',
    institution: 'Komunalno preduzeće / Direkcija za ceste',
  },
  {
    id: 'pozar',
    name: 'Požar',
    shortName: 'Požar',
    icon: '🔥',
    ionicon: 'flame-outline',
    color: '#E11D48',
    institution: 'Vatrogasna brigada / MUP',
  },
  {
    id: 'poplava',
    name: 'Poplava',
    shortName: 'Poplava',
    icon: '🌊',
    ionicon: 'water-outline',
    color: '#0284C7',
    institution: 'Civilna zaštita',
  },
  {
    id: 'zemljotres',
    name: 'Zemljotres',
    shortName: 'Zemljotres',
    icon: '🏔️',
    ionicon: 'pulse-outline',
    color: '#7C3AED',
    institution: 'Civilna zaštita / Seizmološki zavod',
  },
  {
    id: 'kliziste',
    name: 'Klizište',
    shortName: 'Klizište',
    icon: '⛰️',
    ionicon: 'trending-down-outline',
    color: '#B45309',
    institution: 'Civilna zaštita / Geološki zavod',
  },
  {
    id: 'infrastruktura',
    name: 'Oštećenje infrastrukture',
    shortName: 'Infrastruktura',
    icon: '🏗️',
    ionicon: 'construct-outline',
    color: '#475569',
    institution: 'Komunalno preduzeće / Općina',
  },
];

export const Priorities: { id: ReportPriorityId; label: string; color: string }[] = [
  { id: 'nizak', label: 'Nizak', color: '#64748B' },
  { id: 'srednji', label: 'Srednji', color: '#0284C7' },
  { id: 'visok', label: 'Visok', color: '#F97316' },
  { id: 'kritican', label: 'Kritičan', color: '#E11D48' },
];

export const Statuses: Record<ReportStatus, string> = {
  novo: 'Novo',
  u_obradi: 'U obradi',
  rijeseno: 'Riješeno',
};

export const ModerationLabels: Record<ModerationStatus, string> = {
  pending: 'Čeka odobrenje',
  approved: 'Odobreno',
  rejected: 'Odbijeno',
};

export function getCategory(id: string): Category {
  return Categories.find((c) => c.id === id) ?? Categories[Categories.length - 1];
}
