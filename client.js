'use strict';

const net = require('node:net');
const dgram = require('node:dgram');

const HOST = '127.0.0.1';
const TCP_PORT = 41159;
const UDP_PORT = 41160;

function createMessages(count) {
  return Array.from(
    { length: count },
    (_, index) => String(index + 1).padStart(2, '0') + '|Сообщение_' + (index + 1),
  );
}

const messages = createMessages(8);

function sendTcp(items) {
  return new Promise((resolve, reject) => {
    const acknowledgements = new Set();
    const socket = net.createConnection({ host: HOST, port: TCP_PORT });
    let buffer = '';

    socket.setEncoding('utf8');
    socket.setTimeout(3000);

    socket.on('connect', () => {
      for (const item of items) {
        socket.write(item + '\n');
      }
    });

    socket.on('data', (chunk) => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (line.startsWith('ACK|')) acknowledgements.add(line.slice(4));
      }
      if (acknowledgements.size === items.length) socket.end();
    });

    socket.on('end', () => resolve(acknowledgements.size));
    socket.on('timeout', () =>
      socket.destroy(new Error('TCP: превышено ожидание')),
    );
    socket.on('error', reject);
  });
}

function sendUdp(items) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    const acknowledgements = new Set();

    socket.on('message', (buffer) => {
      const line = buffer.toString('utf8');
      if (line.startsWith('ACK|')) acknowledgements.add(line.slice(4));
    });

    socket.on('error', reject);

    socket.bind(0, HOST, () => {
      for (const item of items) {
        socket.send(item, UDP_PORT, HOST);
      }

      setTimeout(() => {
        socket.close();
        resolve(acknowledgements.size);
      }, 1200);
    });
  });
}

async function runBatch(items) {
  const tcp = await sendTcp(items);
  const udp = await sendUdp(items);

  const tcpUnconfirmed = items.length - tcp;
  const udpUnconfirmed = items.length - udp;

  const tcpLossRate = ((tcpUnconfirmed / items.length) * 100).toFixed(1);
  const udpLossRate = ((udpUnconfirmed / items.length) * 100).toFixed(1);

  console.log(`TCP: ${tcp}/${items.length} (не подтверждено: ${tcpUnconfirmed}, доля потерь: ${tcpLossRate}%)`);
  console.log(`UDP: ${udp}/${items.length} (не подтверждено: ${udpUnconfirmed}, доля потерь: ${udpLossRate}%)`);
}

async function main() {
  console.log('--- Временный тест: 12 сообщений ---');
  await runBatch(createMessages(12));

  console.log('\n--- Исходное значение: 8 сообщений ---');
  await runBatch(messages);

  console.log(
    '\nРазличие: TCP устанавливает соединение и гарантирует доставку всех пакетов (0% потерь), а UDP отправляет датаграммы без установки соединения, поэтому при увеличении числа сообщений доля отсутствующих ответов сохраняется.',
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
