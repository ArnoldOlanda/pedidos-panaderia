import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  isAlertSoundEnabled,
  playAlertSound,
  setAlertSoundEnabled,
} from '../lib/alert-sound';

/**
 * The switch of the sound of the alert of a new order.
 *
 * It sits in the header of the panel: the sound is the one part of the
 * alert that can bother the person who works there, so she can turn it off
 * without leaving the panel.
 */
export function OrderAlertSoundToggle() {
  const [enabled, setEnabled] = useState(isAlertSoundEnabled);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={
        enabled
          ? 'Silenciar el aviso de los pedidos nuevos'
          : 'Activar el aviso sonoro de los pedidos nuevos'
      }
      title={enabled ? 'Silenciar el aviso sonoro' : 'Activar el aviso sonoro'}
      className="text-muted-foreground"
      onClick={() => {
        const next = !enabled;
        setEnabled(next);
        setAlertSoundEnabled(next);
        // Turning it on says so right away: the person hears what she is
        // turning on.
        if (next) playAlertSound();
      }}
    >
      {enabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
    </Button>
  );
}
