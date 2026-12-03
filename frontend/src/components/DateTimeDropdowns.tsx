import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Clock, X } from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatDateDisplay(val: string): string {
  if (!val || !val.includes('-')) return 'Select date';
  const [y, m, d] = val.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 'Select date';
  return `${String(d).padStart(2, '0')} ${MONTH_NAMES[m - 1]?.slice(0, 3)} ${y}`;
}

/**
 * Interactive Calendar Modal/Popover Date Picker -> outputs YYYY-MM-DD
 * Highlights Today's date & auto-positions upward if near bottom of screen.
 */
export const DateDropdown: React.FC<{
  value: string;
  onChange: (val: string) => void;
  allowEmpty?: boolean;
}> = ({ value, onChange, allowEmpty = false }) => {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const todayIso = getTodayIso();
  const initial = value && value.includes('-') ? new Date(value.slice(0, 10) + 'T00:00:00') : new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const toggleOpen = () => {
    if (!open && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setOpenUp(rect.bottom + 330 > window.innerHeight);
    }
    setOpen((o) => !o);
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectDay = (day: number) => {
    const formatted = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(formatted);
    setOpen(false);
  };

  const selectToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onChange(todayIso);
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={toggleOpen}
        className="input flex items-center justify-between gap-2 text-left hover:border-orange-400 focus:ring-orange-500 whitespace-nowrap"
      >
        <span className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-orange-500 shrink-0" />
          <span className={value ? 'text-slate-800 font-medium' : 'text-slate-400'}>
            {formatDateDisplay(value)}
          </span>
        </span>
        {allowEmpty && value && (
          <X
            className="w-3.5 h-3.5 text-slate-400 hover:text-rose-500 shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
          />
        )}
      </button>

      {open && (
        <div
          className={`absolute left-0 z-50 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 ${
            openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-orange-50 text-slate-600 hover:text-orange-600"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="font-semibold text-sm text-slate-800">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-orange-50 text-slate-600 hover:text-orange-600"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400 mb-1.5">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isSelected = value?.slice(0, 10) === iso;
              const isToday = todayIso === iso;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={`relative h-8 w-8 mx-auto rounded-lg font-medium transition flex items-center justify-center ${
                    isSelected
                      ? 'bg-orange-500 text-white shadow-sm'
                      : isToday
                      ? 'bg-indigo-50 text-indigo-700 font-bold ring-2 ring-indigo-500'
                      : 'text-slate-700 hover:bg-orange-50 hover:text-orange-600'
                  }`}
                >
                  {day}
                  {isToday && (
                    <span
                      className={`absolute bottom-0.5 w-1 h-1 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-indigo-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
            <button type="button" onClick={selectToday} className="text-orange-600 font-semibold hover:underline">
              Today
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-slate-500 hover:text-slate-700">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Alarm-Clock Style Time Picker -> outputs HH:mm (24h)
 * Auto-positions upward and right-aligned if near bottom/right edge of screen.
 */
export const TimeDropdown: React.FC<{
  value: string;
  onChange: (val: string) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const [hStr, mStr] = (value || '10:00').slice(0, 5).split(':');
  const h24 = Number(hStr ?? 10);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const min = Number(mStr ?? 0);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const toggleOpen = () => {
    if (!open && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setOpenUp(rect.bottom + 310 > window.innerHeight);
      setAlignRight(rect.left + 260 > window.innerWidth);
    }
    setOpen((o) => !o);
  };

  const commit = (nextH12: number, nextMin: number, nextPeriod: 'AM' | 'PM') => {
    let h = nextH12 % 12;
    if (nextPeriod === 'PM') h += 12;
    onChange(`${String(h).padStart(2, '0')}:${String(nextMin).padStart(2, '0')}`);
  };

  const stepHour = (delta: number) => {
    let next = h12 + delta;
    if (next > 12) next = 1;
    if (next < 1) next = 12;
    commit(next, min, period);
  };

  const stepMinute = (delta: number) => {
    let next = (min + delta + 60) % 60;
    commit(h12, next, period);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={toggleOpen}
        className="input flex items-center justify-between gap-2 text-left hover:border-indigo-400 whitespace-nowrap"
      >
        <span className="flex items-center gap-2 font-medium text-slate-800">
          <Clock className="w-4 h-4 text-indigo-500 shrink-0" />
          <span>
            {String(h12).padStart(2, '0')}:{String(min).padStart(2, '0')} {period}
          </span>
        </span>
      </button>

      {open && (
        <div
          className={`absolute z-50 w-64 bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 p-4 ${
            openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${alignRight ? 'right-0' : 'left-0'}`}
        >
          <div className="text-[11px] uppercase tracking-wider text-orange-400 font-semibold text-center mb-3">
            Set Alarm Time
          </div>

          <div className="flex items-center justify-center gap-3">
            {/* Hour Wheel */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => stepHour(1)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-orange-400"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <div className="w-14 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-2xl font-bold tracking-wider">
                {String(h12).padStart(2, '0')}
              </div>
              <button
                type="button"
                onClick={() => stepHour(-1)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-orange-400"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>

            <span className="text-2xl font-bold text-orange-400 pb-1">:</span>

            {/* Minute Wheel */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => stepMinute(1)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-orange-400"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <div className="w-14 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-2xl font-bold tracking-wider">
                {String(min).padStart(2, '0')}
              </div>
              <button
                type="button"
                onClick={() => stepMinute(-1)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-orange-400"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>

            {/* AM/PM Toggle */}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => commit(h12, min, 'AM')}
                className={`px-2.5 py-2 rounded-lg text-xs font-bold transition ${
                  period === 'AM' ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                AM
              </button>
              <button
                type="button"
                onClick={() => commit(h12, min, 'PM')}
                className={`px-2.5 py-2 rounded-lg text-xs font-bold transition ${
                  period === 'PM' ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                PM
              </button>
            </div>
          </div>

          {/* Quick Minute Presets */}
          <div className="grid grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-slate-800">
            {[0, 15, 30, 45].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => commit(h12, m, period)}
                className={`py-1 rounded-md text-xs font-medium transition ${
                  min === m ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                :{String(m).padStart(2, '0')}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-full mt-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
};

/**
 * Combined Calendar Date + Alarm Time Picker -> outputs YYYY-MM-DDTHH:mm
 */
export const DateTimeDropdown: React.FC<{
  value: string;
  onChange: (val: string) => void;
}> = ({ value, onChange }) => {
  const [datePart, timePart] = (value || `${new Date().toISOString().slice(0, 10)}T10:00`).split('T');
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <DateDropdown
        value={datePart}
        onChange={(d) => onChange(`${d}T${(timePart || '10:00').slice(0, 5)}`)}
      />
      <TimeDropdown
        value={(timePart || '10:00').slice(0, 5)}
        onChange={(t) => onChange(`${datePart || new Date().toISOString().slice(0, 10)}T${t}`)}
      />
    </div>
  );
};
