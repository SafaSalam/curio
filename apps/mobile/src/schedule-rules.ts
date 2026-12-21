import { isValidLocalTime, isValidTimeZone } from '@curio/scheduling';

export interface Schedule {
  morningDeliveryTime: string;
  eveningDeliveryTime: string;
  timezone: string;
}

/** Returns a user-facing problem with the schedule, or null when it is valid. */
export function scheduleProblem(s: Schedule): string | null {
  if (!isValidLocalTime(s.morningDeliveryTime))
    return 'Morning time should look like 09:00 (24-hour).';
  if (!isValidLocalTime(s.eveningDeliveryTime))
    return 'Evening time should look like 19:00 (24-hour).';
  if (s.morningDeliveryTime >= s.eveningDeliveryTime)
    return 'The morning lesson must come before the evening lesson.';
  if (!isValidTimeZone(s.timezone))
    return 'That timezone isn’t recognised. Use a name like Europe/London.';
  return null;
}
