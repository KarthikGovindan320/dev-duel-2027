export const schema = `
  CREATE TABLE IF NOT EXISTS demo_sessions (
    id uuid PRIMARY KEY,
    minute integer NOT NULL CHECK (minute BETWEEN 0 AND 1440 AND minute % 10 = 0)
  );

  ALTER TABLE demo_sessions
    ADD COLUMN IF NOT EXISTS live boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS next_tick_at bigint;

  CREATE TABLE IF NOT EXISTS court_slots (
    session_id uuid REFERENCES demo_sessions ON DELETE CASCADE,
    id text NOT NULL,
    court text NOT NULL,
    starts integer NOT NULL CHECK (starts BETWEEN 0 AND 1380 AND starts % 60 = 0),
    ends integer NOT NULL CHECK (ends = starts + 60),
    closed text CHECK (length(trim(closed)) BETWEEN 1 AND 120),
    PRIMARY KEY (session_id, id),
    UNIQUE (session_id, court, starts)
  );

  CREATE TABLE IF NOT EXISTS court_claims (
    session_id uuid NOT NULL,
    slot_id text NOT NULL,
    student text NOT NULL,
    place integer NOT NULL CHECK (place >= 0),
    previous_place integer GENERATED ALWAYS AS (nullif(place, 0) - 1) STORED,
    checked_in boolean NOT NULL DEFAULT false,
    deadline integer CHECK (deadline BETWEEN 1 AND 1440),
    PRIMARY KEY (session_id, student),
    UNIQUE (session_id, slot_id, place),
    FOREIGN KEY (session_id, slot_id) REFERENCES court_slots ON DELETE CASCADE,
    FOREIGN KEY (session_id, slot_id, previous_place)
      REFERENCES court_claims (session_id, slot_id, place),
    CHECK (
      (place = 0 AND checked_in = (deadline IS NULL)) OR
      (place > 0 AND NOT checked_in AND deadline IS NULL)
    )
  );

  CREATE TABLE IF NOT EXISTS court_events (
    session_id uuid REFERENCES demo_sessions ON DELETE CASCADE,
    id bigint GENERATED ALWAYS AS IDENTITY,
    minute integer NOT NULL,
    text text NOT NULL,
    PRIMARY KEY (session_id, id)
  );
`;
