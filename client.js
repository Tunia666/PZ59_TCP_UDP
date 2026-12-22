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
      for (const message of items) socket.write(message + "\n");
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
      for (const message of items) {
        socket.send(Buffer.from(message), UDP_PORT, HOST);
      }
      setTimeout(() => {
        socket.close();
        resolve(acknowledgements.size);
      }, 1200);
    });
  });
}

async function main() {
  const tcp = await sendTcp(messages);
  const udp = await sendUdp(messages);
  const total = messages.length;
  console.log("TCP: " + tcp + "/" + total + " (неподтверждено: " + (total - tcp) + ")");
  console.log("UDP: " + udp + "/" + total + " (неподтверждено: " + (total - udp) + ")");
  console.log(
    "TCP гарантирует доставку и повторную передачу потерянных сегментов, поэтому подтверждения получены для всех сообщений. " +
      "UDP не подтверждает доставку: сервер намеренно не ответил на часть датаграмм, и клиент не знает о потере.",
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
