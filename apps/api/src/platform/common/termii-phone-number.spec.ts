import { toTermiiPhoneNumber } from './termii-phone-number';

describe('toTermiiPhoneNumber', () => {
  it.each([
    '08012345678',
    '+2348012345678',
    '2348012345678',
    '8012345678',
    '+234 801 234 5678',
    '+234 (0) 801 234 5678',
  ])(
    'formats %s as digits with the country code first',
    (phone) => {
      expect(toTermiiPhoneNumber(phone)).toBe('2348012345678');
    },
  );
});
