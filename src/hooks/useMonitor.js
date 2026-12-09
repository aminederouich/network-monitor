import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export function useMonitor(onAlert) {
  const [data, setData] = useState(null);
  const [connection, setConnection] = useState('connecting');
  const alertHandler = useRef(onAlert);
  useLayoutEffect(() => {
    alertHandler.current = onAlert;
  }, [onAlert]);

  useEffect(() => {
    let socket;
    let timer;
    let stopped = false;
    function connect() {
      setConnection('connecting');
      const currentSocket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/monitor-ws`);
      socket = currentSocket;
      const isActive = () => !stopped && socket === currentSocket;
      currentSocket.onopen = () => {
        if (isActive()) setConnection('connected');
      };
      currentSocket.onmessage = event => {
        if (!isActive()) return;
        let message;
        try {
          message = JSON.parse(event.data);
        } catch (error) {
          console.error('Données de surveillance invalides :', error);
          setConnection('error');
          return;
        }
        if (!message || typeof message !== 'object' || Array.isArray(message)) {
          console.error('Données de surveillance invalides : le message doit être un objet.');
          setConnection('error');
          return;
        }
        if (message.type !== 'init' && message.status === 'offline' && message.outages?.at(-1)?.end === null) {
          alertHandler.current();
        }
        setData(previous => message.type === 'init'
          ? message
          : { ...message, outages: message.outages ?? previous?.outages ?? [] });
      };
      currentSocket.onerror = () => {
        if (isActive()) setConnection('error');
      };
      currentSocket.onclose = () => {
        if (isActive()) {
          socket = null;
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
