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
  icon: string;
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
  photos: string[] | null;
  created_at: string;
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
    icon: '🕳️',
    color: '#E67E22',
    institution: 'Komunalno preduzeće / Direkcija za ceste',
  },
  {
    id: 'pozar',
    name: 'Požar',
    icon: '🔥',
    color: '#E74C3C',
    institution: 'Vatrogasna brigada / MUP',
  },
  {
    id: 'poplava',
    name: 'Poplava',
    icon: '🌊',
    color: '#3498DB',
    institution: 'Civilna zaštita',
  },
  {
    id: 'zemljotres',
    name: 'Zemljotres',
    icon: '🏔️',
    color: '#8B4513',
    institution: 'Civilna zaštita / Seizmološki zavod',
  },
  {
    id: 'kliziste',
    name: 'Klizište',
    icon: '⛰️',
    color: '#795548',
    institution: 'Civilna zaštita / Geološki zavod',
  },
  {
    id: 'infrastruktura',
    name: 'Oštećenje infrastrukture',
    icon: '🏗️',
    color: '#7F8C8D',
    institution: 'Komunalno preduzeće / Općina',
  },
];

export const Priorities: { id: ReportPriorityId; label: string }[] = [
  { id: 'nizak', label: 'Nizak' },
  { id: 'srednji', label: 'Srednji' },
  { id: 'visok', label: 'Visok' },
  { id: 'kritican', label: 'Kritičan' },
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
