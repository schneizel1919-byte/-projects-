import { useState, useEffect } from 'react';

export const TimeDisplay = ({ timeZone, className = '' }) => {
  const [time, setTime] = useState({ hours: '', minutes: '', seconds: '', dayPeriod: '' });

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const options = {
        timeZone: timeZone || undefined,
        hour12: true,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      };
      const formatter = new Intl.DateTimeFormat('en-US', options);
      const parts = formatter.formatToParts(now);

      setTime({
        hours: parts.find(p => p.type === 'hour')?.value || '',
        minutes: parts.find(p => p.type === 'minute')?.value || '',
        seconds: parts.find(p => p.type === 'second')?.value || '',
        dayPeriod: parts.find(p => p.type === 'dayPeriod')?.value || '',
      });
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [timeZone]);

  return (
    <div className={`time-display ${className}`}>
      <span>{time.hours}</span>
      <span className="time-blink">:</span>
      <span>{time.minutes}</span>
      <span className="time-blink">:</span>
      <span>{time.seconds}</span>
      <span style={{ marginLeft: '4px', opacity: 0.7, fontSize: '0.85em' }}>{time.dayPeriod}</span>
    </div>
  );
};

export default TimeDisplay;
