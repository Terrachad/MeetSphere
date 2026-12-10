import { deviceName } from './DevicePicker';

describe('deviceName', () => {
  it('drops the USB ids browsers add to a device’s name', () => {
    expect(deviceName('Integrated Webcam (0bda:58f4)')).toBe('Integrated Webcam');
    expect(deviceName('Microphone Array (Realtek(R) Audio)')).toBe('Microphone Array (Realtek(R) Audio)');
  });

  it('names a phone’s cameras by the side they face', () => {
    expect(deviceName('camera2 1, facing front')).toBe('Front camera');
    expect(deviceName('camera2 0, facing back')).toBe('Back camera');
  });
});
