export const shorthands = undefined;

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS device (
      id varchar(255) PRIMARY KEY,
      name varchar(255),
      latitude double precision,
      longitude double precision,
      "heightInCm" double precision
    );

    CREATE TABLE IF NOT EXISTS device_data (
      id varchar(255) NOT NULL,
      timestamp timestamp NOT NULL DEFAULT current_timestamp,
      distance real NOT NULL
    );

    INSERT INTO device (id)
    SELECT DISTINCT id
    FROM device_data
    ON CONFLICT (id) DO NOTHING;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'device_data'::regclass
          AND conname = 'device_data_id_fkey'
      ) THEN
        ALTER TABLE device_data
          ADD CONSTRAINT device_data_id_fkey
          FOREIGN KEY (id) REFERENCES device(id) ON DELETE CASCADE;
      END IF;
    END
    $$;

    CREATE INDEX IF NOT EXISTS device_data_id_timestamp_idx
      ON device_data (id, timestamp DESC);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS device_data;
    DROP TABLE IF EXISTS device;
  `);
};
