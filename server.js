'use strict';
const net = require('node:net');
const dgram = require('node:dgram');
const HOST = '127.0.0.1';
const TCP_PORT = 41159;
const UDP_PORT = 41160;

const tcpServer = net.createServer((socket) => {
  let pending = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => {
    pending += chunk;
    let index;
    while ((index = pending.indexOf('\n')) !== -1) {
      const message = pending.slice(0, index).trim();
      pending = pending.slice(index + 1);
      if (!message) continue;
      const id = message.split('|')[0];
      console.log('[TCP] Получено: ' + message);
      socket.write('ACK|' + id + '\n');
    }
  });
  socket.on('error', (error) => console.error('[TCP] ' + error.message));
});

const udpServer = dgram.createSocket('udp4');
let udpCounter = 0;
udpServer.on('message', (message, remote) => {
  udpCounter += 1;
  const text = message.toString('utf8');
  const id = text.split('|')[0];
  console.log('[UDP] Получено: ' + text);
  // Учебная имитация отсутствующего ответа на уровне приложения.
  // Это НЕ реальная потеря сетевого пакета и НЕ поведение самого UDP.
  if (udpCounter % 4 === 0) {
    console.log('[UDP] Демонстрация: сервер не отправил ACK для ' + id);
    return;
  }
  udpServer.send(Buffer.from('ACK|' + id), remote.port, remote.address);
});
udpServer.on('error', (error) => console.error('[UDP] ' + error.message));

tcpServer.listen(TCP_PORT, HOST, () => console.log('TCP: ' + HOST + ':' + TCP_PORT));
udpServer.bind(UDP_PORT, HOST, () => console.log('UDP: ' + HOST + ':' + UDP_PORT));
process.on('SIGINT', () => {
  tcpServer.close();
  udpServer.close();
  setTimeout(() => process.exit(0), 100);
});