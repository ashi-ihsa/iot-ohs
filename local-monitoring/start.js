const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const dotenv = require('dotenv');

const directory = __dirname;
const envPath = path.join(directory, '.env');
const userDirectory = path.join(directory, 'nodered-data');
const flowPath = path.join(directory, 'flow.json');
const userFlowPath = path.join(userDirectory, 'flows.json');

function hasDatabaseConfiguration(values) {
  return ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']
    .every((key) => Object.prototype.hasOwnProperty.call(values, key)) &&
    /^\d+$/.test(values.PGPORT) &&
    Number(values.PGPORT) >= 1 &&
    Number(values.PGPORT) <= 65535 &&
    Boolean(values.PGHOST && values.PGDATABASE && values.PGUSER);
}

function ensureConfiguration() {
  const values = fs.existsSync(envPath)
    ? dotenv.parse(fs.readFileSync(envPath))
    : {};

  if (!hasDatabaseConfiguration(values)) {
    const result = spawnSync(process.execPath, [path.join(directory, 'setup.js')], {
      cwd: directory,
      stdio: 'inherit'
    });
    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      process.exitCode = result.status || 1;
      return false;
    }
  }
  return true;
}

function main() {
  if (!ensureConfiguration()) {
    return;
  }

  const result = dotenv.config({ path: envPath });
  if (result.error) {
    throw result.error;
  }

  const port = process.env.PORT || '1880';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('PORT-ը պետք է լինի 1-ից 65535 ամբողջ թիվ։');
  }

  fs.mkdirSync(userDirectory, { recursive: true });
  if (!fs.existsSync(userFlowPath) && fs.existsSync(flowPath)) {
    fs.copyFileSync(flowPath, userFlowPath);
  }

  console.log(`Node-RED Flow Editor: http://localhost:${port}`);
  console.log(`Dashboard:            http://localhost:${port}/dashboard/main`);

  const redEntryPoint = path.join(directory, 'node_modules', 'node-red', 'red.js');
  const child = spawn(
    process.execPath,
    [redEntryPoint, '-u', './nodered-data', '-p', port],
    { cwd: directory, stdio: 'inherit', env: process.env }
  );

  child.on('error', (error) => {
    console.error(`Չհաջողվեց գործարկել Node-RED-ը․ ${error.message}`);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.exitCode = signal ? 1 : (code === null ? 1 : code);
  });

  process.on('SIGINT', () => child.kill('SIGINT'));
  process.on('SIGTERM', () => child.kill('SIGTERM'));
}

try {
  main();
} catch (error) {
  console.error(`Գործարկումը չհաջողվեց․ ${error.message}`);
  process.exitCode = 1;
}
