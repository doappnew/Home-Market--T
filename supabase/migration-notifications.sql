-- Cloche de notifications : lien de destination + index (idempotent)
alter table notifications add column if not exists link text;
create index if not exists notifications_user_idx on notifications (user_id, read, created_at desc);
