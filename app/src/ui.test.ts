import { expect, test } from 'vitest';
import { deviceFor } from './ui.tsx';

test.each([
  [390, 780, 'phone'],
  [844, 390, 'phone'],
  [600, 960, 'portrait'],
  [820, 1180, 'portrait'],
  [1180, 820, 'landscape'],
])('%i by %i is a %s', (width, height, device) => expect(deviceFor(width, height)).toBe(device));
