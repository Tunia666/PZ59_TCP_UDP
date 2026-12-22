"use strict";
const net = require("node:net");
const dgram = require("node:dgram");

const HOST = "127.0.0.1";
const TCP_PORT = 41159;
const UDP_PORT = 41160;

const messages = Array.from(
  { length: 8 },
  (_, index) =>
    String(index + 1).padStart(2, "0") + "|Сообщение_" + (index + 1),
);

function sendTcp(items) {
  return new Promise((resolve, reject) => {
    const acknowledgements = new Set();
    const socket = net.createConnection({ host: HOST, port: TCP_PORT });
    let buffer = "";
    socket.setEncoding("utf8");
    socket.setTimeout(3000);

    socket.on("connect", () => {
      for (const msg of items) {
        socket.write(msg + "\n");
      }
    });

    socket.on("data", (chunk) => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (line.startsWith("ACK|")) acknowledgements.add(line.slice(4));
      }
      if (acknowledgements.size === items.length) socket.end();
    });

    socket.on("end", () => resolve(acknowledgements.size));
    socket.on("timeout", () =>
      socket.destroy(new Error("TCP: превышено ожидание")),
    );
    socket.on("error", reject);
  });
}

function sendUdp(items) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket("udp4");
    const acknowledgements = new Set();

    socket.on("message", (buffer) => {
      const line = buffer.toString("utf8");
      if (line.startsWith("ACK|")) acknowledgements.add(line.slice(4));
    });

    socket.on("error", reject);

    socket.bind(0, HOST, () => {
      for (const msg of items) {
        socket.send(Buffer.from(msg, "utf8"), UDP_PORT, HOST);
      }

      setTimeout(() => {
        socket.close();
        resolve(acknowledgements.size);
      }, 1200);
    });
  });
}

async function main() {
  const total = messages.length;
  const tcp = await sendTcp(messages);
  const udp = await sendUdp(messages);
  const tcpUnconfirmed = total - tcp;
  const udpUnconfirmed = total - udp;
  console.log(`TCP: ${tcp}/${total} (не подтверждено: ${tcpUnconfirmed})`);
  console.log(`UDP: ${udp}/${total} (не подтверждено: ${udpUnconfirmed})`);
  console.log(
    "Вывод: TCP устанавливает соединение и подтверждает все сообщения (8/8). " +
      "UDP отправляет датаграммы без установления соединения; в эксперименте сервер " +
      "намеренно не отправляет прикладной ответ ACK на каждое 4-е сообщение (имитация " +
      "отсутствия прикладного подтверждения, а не потери IP-пакета).",
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
