create table rate (
    currency text primary key check (currency in ('EUR', 'BTC')),
    czk      numeric(18, 8) not null check (czk > 0),
    valid_at timestamptz not null
);
