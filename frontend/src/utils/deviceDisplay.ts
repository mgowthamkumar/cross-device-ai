import { Laptop, Monitor, Smartphone, Tablet } from 'lucide-react';
import type { Device } from '../types';

export const FORM_FACTOR_LABELS: Record<Device['formFactor'], string> = {
  desktop: 'Desktop',
  laptop: 'Laptop',
  phone: 'Phone',
  tablet: 'Tablet',
};

export function getDeviceIcon(formFactor: Device['formFactor']) {
  switch (formFactor) {
    case 'desktop':
      return Monitor;
    case 'laptop':
      return Laptop;
    case 'tablet':
      return Tablet;
    default:
      return Smartphone;
  }
}

export function getConnectionQuality(device: Pick<Device, 'status' | 'latencyMs'>): {
  label: string;
  bars: number;
  textClass: string;
  barClass: string;
} {
  if (device.status === 'offline' || device.latencyMs === null) {
    return { label: 'Offline', bars: 0, textClass: 'text-rose-300', barClass: 'bg-rose-400' };
  }
  if (device.latencyMs <= 20) {
    return { label: 'Excellent', bars: 4, textClass: 'text-emerald-300', barClass: 'bg-emerald-400' };
  }
  if (device.latencyMs <= 35) {
    return { label: 'Good', bars: 3, textClass: 'text-blue-300', barClass: 'bg-blue-400' };
  }
  if (device.latencyMs <= 60) {
    return { label: 'Fair', bars: 2, textClass: 'text-amber-300', barClass: 'bg-amber-400' };
  }
  return { label: 'Weak', bars: 1, textClass: 'text-rose-300', barClass: 'bg-rose-400' };
}
