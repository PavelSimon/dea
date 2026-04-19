-- DEA-2 v0: telemetry schema (see /DEA/issues/DEA-2#document-plan)
CREATE EXTENSION IF NOT EXISTS timescaledb;

CREATE TABLE IF NOT EXISTS devices (
  id          uuid PRIMARY KEY,
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS readings (
  device_id  uuid        NOT NULL REFERENCES devices(id),
  ts         timestamptz NOT NULL,
  metric     text        NOT NULL,
  value      double precision NOT NULL
);

-- Idempotent hypertable creation.
SELECT create_hypertable('readings', 'ts', if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS readings_device_metric_ts_idx
  ON readings (device_id, metric, ts DESC);
