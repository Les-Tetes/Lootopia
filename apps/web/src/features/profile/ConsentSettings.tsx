import { useState } from 'react';

import { ConsentSwitch } from './ConsentSwitch';

import type { ConsentName, Profile } from './profile-api';
import type { JSX } from 'react';

export interface ConsentSettingsProperties {
  // The choices as stored by the API (the cached profile).
  consents: Profile['consents'];
  // Saves one choice and updates the stored choices; throws when the API refuses it.
  onChange: (name: ConsentName, isGranted: boolean) => Promise<void>;
}

// What each consent is for, as the cahier § 8.7 states it (purposes and retention of the GPS coordinates).
const CONSENTS = [
  {
    name: 'geolocation',
    title: 'Position pendant les chasses',
    description:
      'Envoyée seulement quand vous validez une étape de position, pour vérifier la validation et traiter une éventuelle contestation, puis effacée 30 jours après la fin de la partie. Sans elle, ces étapes ne peuvent pas être validées.',
  },
  {
    name: 'notificationsEmail',
    title: 'E-mails de notification',
    description:
      'Facultatifs : rappels et réponses. Les e-mails qui touchent à votre compte sont toujours envoyés.',
  },
] as const;
const CONSENTS_HINT_MESSAGE =
  'Désactivés tant que vous ne les activez pas. Vous pouvez retirer chaque accord ici à tout moment. Chaque choix est enregistré dès que vous le changez.';
const SAVE_FAILED_MESSAGE =
  'Votre choix n’a pas pu être confirmé. L’interrupteur montre le choix enregistré : réessayez si besoin.';

function savedMessage(title: string, isGranted: boolean): string {
  return `${title} : ${isGranted ? 'activé' : 'désactivé'}, choix enregistré.`;
}

/**
The consents of « Données et confidentialité » (RG-05, RG-26). They are not part of the profile form: each
switch saves its choice at once, on its own, and always shows the choice as stored. A consent is so recorded
only by a click of the user, never re-sent from a stale form (RGPD art. 7). One save at a time: the switches
are busy meanwhile, and the result is announced in a live region.
*/
export function ConsentSettings({
  consents,
  onChange,
}: Readonly<ConsentSettingsProperties>): JSX.Element {
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const toggle = async (name: ConsentName, title: string, isGranted: boolean): Promise<void> => {
    setIsSaving(true);
    setNotice(null);
    try {
      await onChange(name, isGranted);
      setNotice({ text: savedMessage(title, isGranted), isError: false });
    } catch {
      setNotice({ text: SAVE_FAILED_MESSAGE, isError: true });
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <>
      <p className="text-sm text-muted-foreground">{CONSENTS_HINT_MESSAGE}</p>
      {CONSENTS.map(({ name, title, description }) => (
        <ConsentSwitch
          key={name}
          title={title}
          description={description}
          isGranted={
            name === 'geolocation'
              ? consents.geolocation.granted
              : consents.notificationsEmail.granted
          }
          isBusy={isSaving}
          onToggle={(isGranted) => {
            void toggle(name, title, isGranted);
          }}
        />
      ))}
      <p
        role="status"
        className={
          notice?.isError === true ? 'text-sm text-refuse' : 'text-sm text-muted-foreground'
        }
      >
        {notice?.text}
      </p>
    </>
  );
}
