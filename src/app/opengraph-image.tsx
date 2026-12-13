import { previewImage, PREVIEW_SIZE } from '@/server/preview-image';

export const size = PREVIEW_SIZE;
export const contentType = 'image/png';
export const alt = 'MeetSphere: start a meeting';

export default function Image() {
  return previewImage(['Start a', 'meeting'], 'Your camera opens first. Nobody sees you until you join.');
}
