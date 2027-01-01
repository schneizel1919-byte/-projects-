import { useState, useEffect } from 'react';

export const TimeDisplay = ({ timeZone, className = '' }) => {
  const [time, setTime] = useState({ hours: '', minutes: '', seconds: '' });

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const options = {
        timeZone: timeZone || undefined,
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      };
      const formatter = new Intl.DateTimeFormat('tr-TR', options);
      const parts = formatter.formatToParts(now);

      setTime({
        hours: parts.find((p) => p.type === 'hour')?.value || '00',
        minutes: parts.find((p) => p.type === 'minute')?.value || '00',
        seconds: parts.find((p) => p.type === 'second')?.value || '00',
      });
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [timeZone]);

  return (
    <div className={`time-display ${className}`} style={{ fontVariantNumeric: 'tabular-nums' }}>
      <span>{time.hours}</span>
      <span className="time-blink">:</span>
      <span>{time.minutes}</span>
      <span className="time-blink">:</span>
      <span>{time.seconds}</span>
    </div>
  );
};

export default TimeDisplay;
