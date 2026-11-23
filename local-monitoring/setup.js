const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { stdin, stdout } = require('node:process');

const directory = __dirname;
const envPath = path.join(directory, '.env');
const userDirectory = path.join(directory, 'nodered-data');

function createPrompter(rl) {
  const bufferedLines = [];
  const pendingAnswers = [];

  rl.on('line', (line) => {
    const resolve = pendingAnswers.shift();
    if (resolve) {
      resolve(line);
    } else {
      bufferedLines.push(line);
    }
  });
  rl.on('close', () => {
    while (pendingAnswers.length) {
      pendingAnswers.shift()(null);
    }
  });
  rl.on('SIGINT', () => rl.close());

  return (label, defaultValue) => {
    const suffix = defaultValue ? ` (${defaultValue})` : '';
    stdout.write(`${label}${suffix}: `);
    const answer = bufferedLines.length
      ? Promise.resolve(bufferedLines.shift())
      : new Promise((resolve) => pendingAnswers.push(resolve));
    return answer.then((line) => {
      if (line === null) {
        throw new Error('Input dibatalkan atau ditutup.');
      }
      const value = line.trim();
      return value || defaultValue || '';
    });
  };
}

function parseDatabaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('DATABASE_URL tidak valid. Gunakan URL postgres:// atau postgresql://.');
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error('DATABASE_URL tidak valid. Gunakan URL postgres:// atau postgresql://.');
  }

  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const port = url.port || '5432';
  const user = decodeURIComponent(url.username);
  if (!database || !user || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('URL harus berisi nama database, user, dan port yang valid.');
  }

  return {
    DATABASE_URL: value,
    PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
    PGPORT: port,
    PGDATABASE: database,
    PGUSER: user,
    PGPASSWORD: decodeURIComponent(url.password)
  };
}

function envLine(key, value) {
  return `${key}=${JSON.stringify(String(value))}`;
}

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const ask = createPrompter(rl);
  try {
    let databaseConfig;
    while (!databaseConfig) {
      const databaseUrl = await ask(
        'PostgreSQL DATABASE_URL (kosongkan untuk mengisi detail manual)',
        ''
      );

      if (!databaseUrl) {
        const host = await ask('PGHOST', 'localhost');
        const port = await ask('PGPORT', '5432');
        const database = await ask('PGDATABASE', '');
        const user = await ask('PGUSER', '');
        const password = await ask('PGPASSWORD', '');
        if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
          stdout.write('PGPORT harus berupa angka antara 1 dan 65535. Silakan masukkan ulang.\n');
          continue;
        }
        if (!host || !database || !user) {
          stdout.write('PGHOST, PGDATABASE, dan PGUSER wajib diisi. Silakan masukkan ulang.\n');
          continue;
        }
        databaseConfig = {
          DATABASE_URL: '',
          PGHOST: host,
          PGPORT: port,
          PGDATABASE: database,
          PGUSER: user,
          PGPASSWORD: password
        };
        continue;
      }

      try {
        databaseConfig = parseDatabaseUrl(databaseUrl);
      } catch (error) {
        stdout.write(`${error.message}\n`);
      }
    }

    const chatId = await ask('Telegram CHAT_ID (opsional)', '');
    const port = await ask('Node-RED port', '1880');
    if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
      throw new Error('Port Node-RED harus berupa angka antara 1 dan 65535.');
    }

    const values = { ...databaseConfig, CHAT_ID: chatId, PORT: port };
    fs.mkdirSync(userDirectory, { recursive: true });
    fs.writeFileSync(
      envPath,
      `${Object.entries(values).map(([key, value]) => envLine(key, value)).join('\n')}\n`,
      { encoding: 'utf8', mode: 0o600 }
    );
    stdout.write(`Konfigurasi tersimpan di ${envPath}\n`);
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(`Setup gagal: ${error.message}`);
  process.exitCode = 1;
});
