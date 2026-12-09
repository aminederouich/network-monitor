import { useEffect, useRef, useState } from 'react';

export function useAlerts() {
  const [enabled, setEnabled] = useState({ notification: false, sound: false });
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const audio = useRef(null);

  async function enable() {
    if (pending) return;
    setPending(true);
    let notificationRequest;
    try {
      notificationRequest = 'Notification' in window
        ? Notification.requestPermission()
        : Promise.resolve('unsupported');
    } catch (error) {
      notificationRequest = Promise.reject(error);
    }
    let soundRequest;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error('Audio non pris en charge.');
      audio.current = audio.current || new AudioContext();
      soundRequest = audio.current.resume();
    } catch (error) {
      soundRequest = Promise.reject(error);
    }
    const [notification, sound] = await Promise.allSettled([notificationRequest, soundRequest]);
    const notificationEnabled = notification.status === 'fulfilled' && notification.value === 'granted';
    const soundEnabled = sound.status === 'fulfilled' && audio.current?.state === 'running';
    setEnabled({ notification: notificationEnabled, sound: soundEnabled });
    const issues = [];
    if (!notificationEnabled) issues.push('Notifications refusées ou indisponibles dans ce navigateur.');
    if (!soundEnabled) issues.push('Son indisponible ou bloqué par le navigateur.');
    setMessage(issues.length ? issues.join(' ') : 'Notifications et son activés pour cet onglet.');
    setPending(false);
  }

  function disable() {
    setEnabled({ notification: false, sound: false });
    setMessage('Alertes désactivées.');
  }

  function alertOutage() {
    if (enabled.notification) {
      try {
        new Notification('Coupure détectée', { body: 'La cible 8.8.8.8 ne répond plus au ping.' });
      } catch (error) {
        setMessage(`Notification impossible : ${error.message}`);
      }
    }
    if (enabled.sound && audio.current) {
      const context = audio.current;
      context.resume().then(() => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = 660;
        gain.gain.value = 0.1;
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.3);
      }).catch(error => setMessage(`Son impossible : ${error.message}`));
    }
  }

  useEffect(() => () => {
    if (audio.current) audio.current.close().catch(error => console.error('Fermeture audio impossible :', error));
  }, []);
  return { enabled, message, pending, enable, disable, alertOutage };
}
