-- Run once as migration owner. Set the application role password separately.
begin;
create role labs_khatt_app login noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
create schema labs_khatt;
revoke all on schema labs_khatt from public;
grant usage on schema labs_khatt to labs_khatt_app;
create table labs_khatt.workspaces (
 workspace text primary key check(length(workspace)=64),
 version uuid not null,
 state jsonb not null,
 saved_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days'
);
create index on labs_khatt.workspaces(expires_at);

alter table labs_khatt.workspaces enable row level security;
create policy isolate_workspace on labs_khatt.workspaces for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.workspaces to labs_khatt_app;
create table labs_khatt.rate_limits (
 bucket text primary key, hits integer not null default 1, created_at timestamptz not null default now()
);
alter table labs_khatt.rate_limits enable row level security;
create policy throttle on labs_khatt.rate_limits for all to labs_khatt_app using(true) with check(true);
grant select,insert,update on labs_khatt.rate_limits to labs_khatt_app;

create table labs_khatt.fonts (
 workspace text not null references labs_khatt.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_khatt.fonts enable row level security;
create policy isolate_workspace on labs_khatt.fonts for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.fonts to labs_khatt_app;

create table labs_khatt.designs (
 workspace text not null references labs_khatt.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_khatt.designs enable row level security;
create policy isolate_workspace on labs_khatt.designs for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.designs to labs_khatt_app;

create table labs_khatt.design_versions (
 workspace text not null references labs_khatt.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_khatt.design_versions enable row level security;
create policy isolate_workspace on labs_khatt.design_versions for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.design_versions to labs_khatt_app;

create table labs_khatt.posters (
 workspace text not null references labs_khatt.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_khatt.posters enable row level security;
create policy isolate_workspace on labs_khatt.posters for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.posters to labs_khatt_app;

create table labs_khatt.font_pairs (
 workspace text not null references labs_khatt.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_khatt.font_pairs enable row level security;
create policy isolate_workspace on labs_khatt.font_pairs for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.font_pairs to labs_khatt_app;

create table labs_khatt.favorites (
 workspace text not null references labs_khatt.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_khatt.favorites enable row level security;
create policy isolate_workspace on labs_khatt.favorites for all to labs_khatt_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_khatt.favorites to labs_khatt_app;
commit;
