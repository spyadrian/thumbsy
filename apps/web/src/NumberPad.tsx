import {
  groupThousands,
  parseEstimate,
  pressPadKey,
  type PadDigit,
  type PadKey,
} from '@thumbsy/core';
import { useEffect, useEffectEvent, useState } from 'react';

const digitRows: PadDigit[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['0'],
];

/**
 * The number pad the Player types their Estimate on, with the mouse, by touch
 * or with a physical keyboard. Digits only, grouped as they are typed, with
 * the question's unit beside them. Unstyled.
 */
export function NumberPad({
  unit,
  sending,
  onSend,
}: {
  unit: string;
  sending: boolean;
  onSend: (estimate: number) => void;
}) {
  const [digits, setDigits] = useState('');
  const estimate = parseEstimate(digits);
  const canSend = estimate !== undefined && !sending;

  function press(key: PadKey) {
    setDigits((current) => pressPadKey(current, key));
  }

  function send() {
    if (canSend) onSend(estimate);
  }

  // The physical keyboard listens on the whole page, so the Player can type
  // straight away without focusing anything.
  const sendFromKeyboard = useEffectEvent(send);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = padKeyOf(event.key);
      if (key) {
        event.preventDefault();
        setDigits((current) => pressPadKey(current, key));
      } else if (
        event.key === 'Enter' &&
        !(event.target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
        sendFromKeyboard();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div>
      <p>
        <output aria-label="Your Estimate" aria-live="polite">
          {digits === '' ? '' : groupThousands(Number(digits))} {unit}
        </output>
      </p>
      {digitRows.map((row) => (
        <div key={row.join('')}>
          {row.map((digit) => (
            <button key={digit} type="button" onClick={() => press(digit)}>
              {digit}
            </button>
          ))}
        </div>
      ))}
      <div>
        <button type="button" onClick={() => press('delete')}>
          Delete
        </button>{' '}
        <button type="button" disabled={!canSend} onClick={send}>
          Send
        </button>
      </div>
    </div>
  );
}

function padKeyOf(key: string): PadKey | undefined {
  if (/^[0-9]$/.test(key)) return key as PadDigit;
  if (key === 'Backspace' || key === 'Delete') return 'delete';
  return undefined;
}
