import { useAppearance } from '@/contexts/appearance-context';

export function useTheme() {
  return useAppearance().colors;
}
