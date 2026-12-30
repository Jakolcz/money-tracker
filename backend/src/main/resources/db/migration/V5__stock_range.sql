create table stock_range (
    id                   uuid primary key default uuidv7(),
    owner_id             text not null,
    ticker               text not null,
    currency             text not null check (currency ~ '^[A-Z]{3}$'), -- any, nothing is converted
    expensive_above      numeric(14, 2) not null,
    reasonable_from      numeric(14, 2) not null,
    attractive_from      numeric(14, 2) not null,
    very_attractive_from numeric(14, 2) not null check (very_attractive_from > 0),
    price                numeric(14, 2) check (price > 0), -- null = not known
    date                 date not null, -- of the price and the ranges
    note                 text,
    unique (owner_id, ticker),
    check (expensive_above > reasonable_from
        and reasonable_from > attractive_from
        and attractive_from > very_attractive_from)
);
