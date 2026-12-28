create table snapshot (
    id        uuid primary key default uuidv7(),
    owner_id  text not null,
    date      date not null,
    total_czk numeric(24, 2) not null, -- the largest possible portfolio does not fit 14 digits
    unique (owner_id, date)
);

create table snapshot_type (
    snapshot_id uuid not null references snapshot on delete cascade,
    type        text not null check (type in ('STOCKS', 'CRYPTO', 'REAL_ESTATE', 'CASH', 'BONDS')),
    total_czk   numeric(24, 2) not null,
    primary key (snapshot_id, type)
);

create table goal (
    owner_id    text primary key,
    amount      numeric(14, 2) not null check (amount > 0),
    target_date date not null
);
