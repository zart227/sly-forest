alter table private.rooms
  add column if not exists bot_step_at timestamptz;
