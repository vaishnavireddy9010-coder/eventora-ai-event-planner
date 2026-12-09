import { AlertCircle, ChevronDown, ChevronUp, Play, Square } from 'lucide-react';
import { useState } from 'react';
import { formatMoney } from '../../shared/format.ts';
import type { Currency, EventInput } from '../../shared/types.ts';
import { EVENT_TYPES, PRESETS, todayDateString } from '../utils/presets.ts';

interface EventFormProps {
  isRunning: boolean;
  hasResults: boolean;
  onSubmit: (input: EventInput) => void;
  onCancel: () => void;
}

interface FormErrors {
  eventType?: string;
  customEventType?: string;
  eventDate?: string;
  totalBudget?: string;
  guests?: string;
}

export function EventForm({
  isRunning,
  hasResults,
  onSubmit,
  onCancel,
}: EventFormProps) {
  const [selectedType, setSelectedType] = useState<string>('Workshop');
  const [customType, setCustomType] = useState<string>('');
  const [eventDate, setEventDate] = useState<string>(() => PRESETS[0].build().eventDate);
  const [totalBudget, setTotalBudget] = useState<string>('12000');
  const [currency, setCurrency] = useState<Currency>('INR');
  const [guests, setGuests] = useState<string>('40');
  const [notes, setNotes] = useState<string>(
    'Hands-on student design sprint; keep snacks simple and protect 15m buffers.'
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [collapsed, setCollapsed] = useState(false);

  function applyPreset(presetId: string) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const data = preset.build();
    if (EVENT_TYPES.includes(data.eventType)) {
      setSelectedType(data.eventType);
      setCustomType('');
    } else {
      setSelectedType('Other');
      setCustomType(data.eventType);
    }
    setEventDate(data.eventDate);
    setTotalBudget(String(data.totalBudget));
    setCurrency(data.currency);
    setGuests(String(data.guests));
    setNotes(data.notes);
    setErrors({});
  }

  function validate(): EventInput | null {
    const next: FormErrors = {};
    const resolvedType =
      selectedType === 'Other' ? customType.trim() : selectedType.trim();

    if (!selectedType) {
      next.eventType = 'Pick an event type.';
    } else if (selectedType === 'Other' && !customType.trim()) {
      next.customEventType = 'Tell us what kind of event this is.';
    }

    if (!eventDate) {
      next.eventDate = 'Choose an event date.';
    } else if (eventDate < todayDateString()) {
      next.eventDate = 'Pick today or a future date.';
    }

    const budgetNum = Number(totalBudget);
    if (!totalBudget.trim() || !Number.isFinite(budgetNum) || budgetNum <= 0) {
      next.totalBudget = 'Enter a budget greater than zero.';
    }

    const guestsNum = Number(guests);
    if (!guests.trim() || !Number.isFinite(guestsNum) || guestsNum <= 0) {
      next.guests = 'Enter at least 1 guest.';
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return null;

    return {
      eventType: resolvedType,
      eventDate,
      totalBudget: Math.round(budgetNum),
      currency,
      guests: Math.round(guestsNum),
      notes: notes.trim(),
    };
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isRunning) return;
    const valid = validate();
    if (!valid) return;
    setCollapsed(false);
    onSubmit(valid);
  }

  const resolvedLabel = selectedType === 'Other' ? customType || 'Custom event' : selectedType;

  return (
    <section className="panel" aria-labelledby="event-form-heading">
      <div className="panel-head" style={{ marginBottom: collapsed ? 10 : 18 }}>
        <div>
          <h2 id="event-form-heading" className="panel-title">
            Event Brief
          </h2>
          {!collapsed && (
            <p className="panel-sub">Start with a preset or type your own numbers.</p>
          )}
        </div>

        {hasResults && !isRunning && (
          <button
            type="button"
            className="collapse-btn"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((prev) => !prev)}
          >
            {collapsed ? (
              <>
                <ChevronDown size={14} aria-hidden="true" />
                <span>Edit brief</span>
              </>
            ) : (
              <>
                <ChevronUp size={14} aria-hidden="true" />
                <span>Compact</span>
              </>
            )}
          </button>
        )}
      </div>

      {collapsed ? (
        <div className="brief-summary-bar tabular">
          <span className="brief-pill">{resolvedLabel}</span>
          <span className="brief-pill">{eventDate}</span>
          <span className="brief-pill">{guests} guests</span>
          <span className="brief-pill">{formatMoney(Number(totalBudget) || 0, currency)}</span>
        </div>
      ) : (
        <>
          <div className="preset-row" role="group" aria-label="One-tap event presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="preset-btn"
                disabled={isRunning}
                onClick={() => applyPreset(preset.id)}
              >
                <span className="preset-name">{preset.label}</span>
                <span className="preset-meta tabular">{preset.meta}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="event-type">Event type</label>
                <select
                  id="event-type"
                  className={`select ${errors.eventType ? 'input-error' : ''}`}
                  value={selectedType}
                  disabled={isRunning}
                  onChange={(e) => {
                    setSelectedType(e.target.value);
                    setErrors((prev) => ({ ...prev, eventType: undefined }));
                  }}
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                {errors.eventType && (
                  <span className="error-msg" role="alert">
                    <AlertCircle size={13} aria-hidden="true" />
                    {errors.eventType}
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="event-date">Event date</label>
                <input
                  id="event-date"
                  type="date"
                  min={todayDateString()}
                  className={`input tabular ${errors.eventDate ? 'input-error' : ''}`}
                  value={eventDate}
                  disabled={isRunning}
                  onChange={(e) => {
                    setEventDate(e.target.value);
                    setErrors((prev) => ({ ...prev, eventDate: undefined }));
                  }}
                />
                {errors.eventDate && (
                  <span className="error-msg" role="alert">
                    <AlertCircle size={13} aria-hidden="true" />
                    {errors.eventDate}
                  </span>
                )}
              </div>

              {selectedType === 'Other' && (
                <div className="field field-full">
                  <label htmlFor="custom-event-type">Custom event type</label>
                  <input
                    id="custom-event-type"
                    type="text"
                    placeholder="e.g., Rooftop acoustic night"
                    className={`input ${errors.customEventType ? 'input-error' : ''}`}
                    value={customType}
                    disabled={isRunning}
                    onChange={(e) => {
                      setCustomType(e.target.value);
                      setErrors((prev) => ({ ...prev, customEventType: undefined }));
                    }}
                  />
                  {errors.customEventType && (
                    <span className="error-msg" role="alert">
                      <AlertCircle size={13} aria-hidden="true" />
                      {errors.customEventType}
                    </span>
                  )}
                </div>
              )}

              <div className="field">
                <label htmlFor="total-budget">Total budget</label>
                <input
                  id="total-budget"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  className={`input tabular ${errors.totalBudget ? 'input-error' : ''}`}
                  value={totalBudget}
                  disabled={isRunning}
                  onChange={(e) => {
                    setTotalBudget(e.target.value);
                    setErrors((prev) => ({ ...prev, totalBudget: undefined }));
                  }}
                />
                {errors.totalBudget && (
                  <span className="error-msg" role="alert">
                    <AlertCircle size={13} aria-hidden="true" />
                    {errors.totalBudget}
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="currency">Currency</label>
                <select
                  id="currency"
                  className="select"
                  value={currency}
                  disabled={isRunning}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>

              <div className="field field-full">
                <label htmlFor="guests">Number of guests</label>
                <input
                  id="guests"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  className={`input tabular ${errors.guests ? 'input-error' : ''}`}
                  value={guests}
                  disabled={isRunning}
                  onChange={(e) => {
                    setGuests(e.target.value);
                    setErrors((prev) => ({ ...prev, guests: undefined }));
                  }}
                />
                {errors.guests && (
                  <span className="error-msg" role="alert">
                    <AlertCircle size={13} aria-hidden="true" />
                    {errors.guests}
                  </span>
                )}
              </div>

              <div className="field field-full">
                <label htmlFor="notes">Notes (optional)</label>
                <textarea
                  id="notes"
                  className="textarea"
                  placeholder="Venue vibe, dietary needs, curfew, or gear limits..."
                  value={notes}
                  disabled={isRunning}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={isRunning}>
                <Play size={16} aria-hidden="true" />
                <span>{isRunning ? 'Planning in progress…' : 'Plan my event'}</span>
              </button>

              {isRunning && (
                <button
                  type="button"
                  className="btn-danger-outline"
                  onClick={onCancel}
                >
                  <Square size={15} aria-hidden="true" />
                  <span>Cancel run</span>
                </button>
              )}
            </div>
          </form>
        </>
      )}
    </section>
  );
}
