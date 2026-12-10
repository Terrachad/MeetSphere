'use client';

import { ChevronDownIcon } from '@/components/icons';
import styles from './DevicePicker.module.css';

/** Browsers name devices for engineers: "Integrated Webcam (0bda:58f4)", "camera2 1, facing front". */
export function deviceName(label: string): string {
  if (/facing front/i.test(label)) return 'Front camera';
  if (/facing back/i.test(label)) return 'Back camera';
  return label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '');
}

type DevicePickerProps = {
  label: string;
  devices: MediaDeviceInfo[];
  chosen: string | null;
  onChoose: (deviceId: string) => void;
};

/** A quiet choice of camera or mic, offered only when there is more than one. */
export function DevicePicker({ label, devices, chosen, onChoose }: DevicePickerProps) {
  if (devices.length < 2) return null;
  return (
    <label className={styles.picker}>
      <span className={styles.kind}>{label}</span>
      <span className={styles.field}>
        <select value={chosen ?? ''} onChange={(event) => onChoose(event.target.value)}>
          {devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {deviceName(device.label)}
            </option>
          ))}
        </select>
        <ChevronDownIcon size={12} className={styles.chevron} />
      </span>
    </label>
  );
}
