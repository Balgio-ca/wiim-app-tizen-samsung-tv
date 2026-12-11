-- one row per TV and per day it was used: a random id, the app version and the TV language. No IP, no name, nothing played.
CREATE TABLE IF NOT EXISTS pings (
  day TEXT NOT NULL,
  id TEXT NOT NULL,
  version TEXT,
  lang TEXT,
  PRIMARY KEY (day, id)
);
CREATE INDEX IF NOT EXISTS pings_day ON pings (day);
