require('dotenv').config();
const mqtt = require('mqtt');
const { Pool } = require('pg');

const mqttPrefix = process.env.MQTT_PREFIX;
const mqttUrl = process.env.MQTT_URL;

if (!mqttPrefix || !mqttUrl) {
    throw new Error('MQTT_PREFIX and MQTT_URL must be configured.');
}

const normalizedPrefix = mqttPrefix.replace(/\/+$/, '');
const topicFilters = [
    `${normalizedPrefix}/telemetry/+`,
    `${normalizedPrefix}/alert/+`,
    `${normalizedPrefix}/waterlevel/+`,
];
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

pool.on('error', (err) => {
    console.error('❌ Unexpected error on idle PostgreSQL client', err);
});

const validDevices = new Set();

async function loadValidDevices() {
    try {
        const result = await pool.query('SELECT "id" FROM workers');
        validDevices.clear();
        result.rows.forEach((row) => validDevices.add(row.id));
        console.log(`📋 Cache diperbarui: ${validDevices.size} device terdaftar diizinkan.`);
    } catch (error) {
        console.error('❌ Gagal memuat daftar device:', error.message);
    }
}

function getJakartaTimestamp() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3,
        hourCycle: 'h23',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

    return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}.${values.fractionalSecond}`;
}

const client = mqtt.connect(mqttUrl, {
    reconnectPeriod: 1000,
});
let deviceRefreshInterval;

client.on('connect', async () => {
    console.log('✅ Ingest Worker terhubung ke MQTT Broker!');
    await loadValidDevices();

    if (!deviceRefreshInterval) {
        deviceRefreshInterval = setInterval(loadValidDevices, 5 * 60 * 1000);
    }

    topicFilters.forEach((topicFilter) => {
        client.subscribe(topicFilter, (error) => {
            if (error) {
                console.error(`❌ Gagal subscribe ke ${topicFilter}:`, error.message);
                return;
            }

            console.log(`📡 Subscribed: ${topicFilter}`);
        });
    });
});

client.on('offline', () => {
    console.warn('⚠️ MQTT Client offline. Mencoba menghubungkan kembali...');
});

client.on('error', (err) => {
    console.error('❌ MQTT Error:', err.message);
});

client.on('message', async (topic, payload) => {
    try {
        const topicTypes = ['telemetry', 'alert', 'waterlevel'];
        const matchingType = topicTypes.find((type) => topic.startsWith(`${normalizedPrefix}/${type}/`));
        const topicPrefix = matchingType ? `${normalizedPrefix}/${matchingType}/` : '';
        const deviceId = topicPrefix ? topic.slice(topicPrefix.length) : '';

        if (!matchingType || !deviceId || deviceId.includes('/')) {
            console.warn(`⚠️ Topik tidak valid: ${topic}`);
            return;
        }

        let data;
        try {
            data = JSON.parse(payload.toString());
        } catch {
            console.warn(`⚠️ Payload dari device ${deviceId} bukan format JSON yang valid.`);
            return;
        }

        if (matchingType === 'waterlevel') {
            if (
                data === null
                || typeof data !== 'object'
                || Array.isArray(data)
                || Object.keys(data).length !== 1
                || !Object.prototype.hasOwnProperty.call(data, 'distance')
                || typeof data.distance !== 'number'
                || !Number.isFinite(data.distance)
            ) {
                console.warn(`⚠️ Payload dari device ${deviceId} harus berupa {"distance": number}.`);
                return;
            }

            await pool.query(
                'INSERT INTO device (id) VALUES ($1) ON CONFLICT (id) DO NOTHING',
                [deviceId],
            );
            await pool.query(
                'INSERT INTO device_data (id, timestamp, distance) VALUES ($1, $2, $3)',
                [deviceId, getJakartaTimestamp(), data.distance],
            );
            console.log(`📥 Data waterlevel disimpan untuk device: ${deviceId}`);
            return;
        }

        if (!validDevices.has(deviceId)) {
            console.warn(`🚫 Akses ditolak: Device "${deviceId}" tidak terdaftar dalam sistem.`);
            return;
        }

        const timestamp = new Date().toISOString();

        if (matchingType === 'telemetry') {
            await pool.query(
                `
                    INSERT INTO telemetries ("deviceId", timestamp, longitude, latitude, heartrate, spo2)
                    VALUES ($1, $2, $3, $4, $5, $6)
                `,
                [
                    deviceId,
                    timestamp,
                    data.longitude || 0,
                    data.latitude || 0,
                    data.bpm || 0,
                    data.spo2 || 0,
                ],
            );
            console.log(`📥 Telemetry disimpan untuk device: ${deviceId}`);
        } else if (matchingType === 'alert') {
            await pool.query(
                'INSERT INTO alerts ("deviceId", timestamp) VALUES ($1, $2)',
                [deviceId, timestamp],
            );
            console.warn(`⚠️ Alert disimpan untuk device: ${deviceId}`);
        }
    } catch (error) {
        console.error('❌ Gagal menulis ke Database PostgreSQL:', error.message);
    }
});
