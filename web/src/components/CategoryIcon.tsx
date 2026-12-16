import {
  AlertTriangle,
  Flame,
  Waves,
  Activity,
  Mountain,
  Wrench,
} from 'lucide-react';
import { getCategoryMeta } from '../lib/domain';

interface Props {
  categoryId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const BOX_CLASSES = {
  xs: 'w-6 h-6 rounded-lg',
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-10 h-10 rounded-2xl',
  lg: 'w-12 h-12 rounded-2xl',
};

const ICON_CLASSES = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
};

export default function CategoryIcon({ categoryId, size = 'md' }: Props) {
  const cat = getCategoryMeta(categoryId);
  const iconClass = ICON_CLASSES[size];

  const renderGlyph = () => {
    switch (cat.id) {
      case 'rupa':
        return <AlertTriangle className={iconClass} />;
      case 'pozar':
        return <Flame className={iconClass} />;
      case 'poplava':
        return <Waves className={iconClass} />;
      case 'zemljotres':
        return <Activity className={iconClass} />;
      case 'kliziste':
        return <Mountain className={iconClass} />;
      default:
        return <Wrench className={iconClass} />;
    }
  };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${BOX_CLASSES[size]}`}
      style={{
        backgroundColor: `${cat.color}1E`,
        color: cat.color,
      }}
    >
      {renderGlyph()}
    </span>
  );
}
