import React from 'react';
import { AttendanceActionType, PresenceStatus } from '../hooks/useAttendanceAndPresence';

interface AttendanceDockTileProps {
  presence: PresenceStatus;
  currentShiftState: string;
  lastActiveAt: string;
  onAction: (action: AttendanceActionType) => void;
  onResumePresence: () => void;
}

const BUTTONS: { action: AttendanceActionType; label: string }[] = [
  { action: 'PUNCH_IN', label: 'Punch In' },
  { action: 'PUNCH_OUT', label: 'Punch Out' },
  { action: 'BREAK_IN', label: 'Break In' },
  { action: 'BREAK_OUT', label: 'Break Out' },
  { action: 'LUNCH_IN', label: 'Lunch In' },
  { action: 'LUNCH_OUT', label: 'Lunch Out' },
];

export function AttendanceDockTile({
  presence,
  currentShiftState,
  lastActiveAt,
  onAction,
  onResumePresence,
}: AttendanceDockTileProps) {
  const isNotAvailable = presence === 'NOT_AVAILABLE';

  return (
    <div className="tga-att-strip" role="region" aria-label="Attendance and Availability">
      <button
        type="button"
        className={`tga-presence-pill ${isNotAvailable ? 'is-away' : 'is-active'}`}
        onClick={onResumePresence}
        title={`Last activity: ${lastActiveAt} GST • Auto Not Available after 15m idle`}
      >
        <span className="tga-presence-dot" aria-hidden="true" />
        <span>{isNotAvailable ? 'Not Available' : currentShiftState}</span>
      </button>

      <div className="tga-att-actions">
        {BUTTONS.map((btn) => (
          <button
            key={btn.action}
            type="button"
            className="tga-att-btn"
            onClick={() => onAction(btn.action)}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}
