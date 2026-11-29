-- AI Flashcard Maker From Notes — the events the measurement contract stores.
-- Every visitor event (page_view, task_start, task_complete, export,
-- card_reviewed, ai_lane_click) lands here from POST /api/_site/events.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_time ON shipsite_events (occurred_at);
