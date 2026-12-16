import { useCallback, useEffect, useRef, useState } from 'react';

export type AttendanceActionType =
  | 'PUNCH_IN'
  | 'PUNCH_OUT'
  | 'BREAK_IN'
  | 'BREAK_OUT'
  | 'LUNCH_IN'
  | 'LUNCH_OUT';

export type PresenceStatus = 'AVAILABLE' | 'NOT_AVAILABLE';

export interface AttendanceLogEntry {
  action: AttendanceActionType;
  time: string;
}

const IDLE_LIMIT_MS = 15 * 60 * 1000; // 15 minutes

function formatTimeGST(date = new Date()) {
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Dubai',
  });
}

export function useAttendanceAndPresence() {
  const [presence, setPresence] = useState<PresenceStatus>('AVAILABLE');
  const [lastActiveAt, setLastActiveAt] = useState<string>(() => formatTimeGST());
  const [currentShiftState, setCurrentShiftState] = useState<string>('Ready');
  const [logs, setLogs] = useState<AttendanceLogEntry[]>([]);
  const timerRef = useRef<number | null>(null);

  const markActivity = useCallback(() => {
    setLastActiveAt(formatTimeGST());
    setPresence((prev) => (prev === 'NOT_AVAILABLE' ? 'AVAILABLE' : prev));

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      setPresence('NOT_AVAILABLE');
    }, IDLE_LIMIT_MS);
  }, []);

  useEffect(() => {
    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'pointermove',
      'keydown',
      'wheel',
      'touchstart',
      'focus',
    ];

    const onActivity = () => markActivity();
    const onVisibility = () => {
      if (!document.hidden) markActivity();
    };

    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);

    markActivity();

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [markActivity]);

  const recordAttendance = useCallback(
    (action: AttendanceActionType) => {
      const nowStr = formatTimeGST();
      markActivity();

      const statusMap: Record<AttendanceActionType, string> = {
        PUNCH_IN: 'On Shift',
        PUNCH_OUT: 'Punched Out',
        BREAK_IN: 'On Break',
        BREAK_OUT: 'Back from Break',
        LUNCH_IN: 'On Lunch',
        LUNCH_OUT: 'Back from Lunch',
      };

      setCurrentShiftState(statusMap[action]);
      setLogs((prev) => [{ action, time: nowStr }, ...prev.slice(0, 11)]);
    },
    [markActivity]
  );

  return {
    presence,
    lastActiveAt,
    currentShiftState,
    logs,
    recordAttendance,
    markActivity,
  };
}
