create table budget (
    id         uuid primary key default uuidv7(),
    owner_id   text not null,
    month      date check (extract(day from month) = 1), -- null = the template
    weeks      smallint not null default 4,
    weeks_left smallint not null default 4,
    balance    numeric(14, 2),
    unique nulls not distinct (owner_id, month),
    check (weeks between 0 and 6 and weeks_left between 0 and weeks)
);

create table budget_item (
    id        uuid primary key default uuidv7(),
    budget_id uuid not null references budget on delete cascade,
    position  integer not null,
    name      text not null,
    amount    numeric(14, 2) not null, -- income positive, expense negative
    weekly    boolean not null default false,
    paid      boolean not null default false,
    note      text
);

create index on budget_item (budget_id, position);
