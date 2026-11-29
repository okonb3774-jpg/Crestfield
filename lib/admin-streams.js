const streams = new Set();

function addStream(response) {
  streams.add(response);
  response.write('retry: 3000\n\n');
  response.on('close', () => streams.delete(response));
}

function broadcast(event, payload = {}) {
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const response of streams) {
    if (response.destroyed) {
      streams.delete(response);
      continue;
    }
    response.write(message);
  }
}

module.exports = { addStream, broadcast };
