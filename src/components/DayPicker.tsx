import { DAYS } from '../watch/format';
import { Row, Toggle } from './ui';

/** [days] are numbers from 0 for Monday to 6 for Sunday. */
export function DayPicker({
  days,
  onChange,
}: {
  days: number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <Row>
      {DAYS.map((label, day) => (
        <Toggle
          key={label}
          label={label}
          value={days.includes(day)}
          onChange={on =>
            onChange(on ? [...days, day] : days.filter(other => other !== day))
          }
        />
      ))}
    </Row>
  );
}
