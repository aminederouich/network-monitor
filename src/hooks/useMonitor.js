import { useEffect, useRef, useState } from 'react';

export function useMonitor(onAlert) {
  const [data, setData] = useState(null);
  const [connection, setConnection] = useState('connecting');
  const alertHandler = useRef(onAlert);
  alertHandler.current = onAlert;

  useEffect(() => {
    let socket;
    let timer;
    let stopped = false;
    function connect() {
      setConnection('connecting');
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/monitor-ws`);
      socket.onopen = () => setConnection('connected');
      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data);
          if (message.type !== 'init' && message.status === 'offline' && message.outages?.at(-1)?.end === null) {
            alertHandler.current();
          }
          setData(previous => message.type === 'init'
            ? message
            : { ...message, outages: message.outages ?? previous?.outages ?? [] });
        } catch (error) {
          console.error('Données de surveillance invalides :', error);
          setConnection('error');
        }
      };
      socket.onerror = () => setConnection('error');
      socket.onclose = () => {
        if (!stopped) {
          setData(null);
          setConnection('disconnected');
          timer = setTimeout(connect, 3000);
        }
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, []);
  return { data, connection };
}
