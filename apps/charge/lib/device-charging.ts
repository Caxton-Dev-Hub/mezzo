import type { ChargeableDevice } from '@mezzo/shared-types';
import { BatteryFull, Lightbulb, Smartphone, Speaker, type LucideIcon } from 'lucide-react';

export const DEVICES: Record<ChargeableDevice, { label: string; icon: LucideIcon }> = {
  PHONE: { label: 'Phone', icon: Smartphone },
  POWERBANK: { label: 'Powerbank', icon: BatteryFull },
  MUSIC_BOX: { label: 'Music box', icon: Speaker },
  TOUCH_LIGHT: { label: 'Touch light', icon: Lightbulb },
};
