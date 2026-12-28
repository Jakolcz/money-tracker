create table portfolio_item (
    id       uuid primary key default uuidv7(),
    owner_id text not null,
    type     text not null check (type in ('STOCKS', 'CRYPTO', 'REAL_ESTATE', 'CASH', 'BONDS')),
    name     text not null,
    currency text not null default 'CZK' check (currency in ('CZK', 'EUR', 'BTC')),
    amount   numeric(18, 8) not null default 0,
    note     text
);

create index on portfolio_item (owner_id);

create table purchase (
    id                uuid primary key default uuidv7(),
    portfolio_item_id uuid not null references portfolio_item on delete cascade,
    date              date not null,
    czk               numeric(14, 2) not null check (czk > 0),
    quantity          numeric(18, 8) not null check (quantity > 0)
);

create index on purchase (portfolio_item_id, date);
