-- Run with: node scripts/db.mjs. Every line can run again without harm.
create table if not exists users (id text primary key, email text unique not null, made timestamptz not null default now());
-- Links that let somebody in once, made with scripts/link.mjs.
create table if not exists codes (who text primary key, hash text not null, until timestamptz not null);
create table if not exists sessions (hash text primary key, user_id text not null references users on delete cascade, until timestamptz not null);

alter table users add column if not exists google text unique;
-- They turned counting off (lib/server/usage.js).
alter table users add column if not exists uncounted boolean not null default false;
-- Emails when their family writes (lib/server/mail.js). unmailed: they don't want them. mailed: the last one. seen: the last time they opened the app or their agent read the comments.
alter table users add column if not exists unmailed boolean not null default false;
alter table users add column if not exists mailed timestamptz;
alter table users add column if not exists seen timestamptz;

-- One tree each. data is the same file the app keeps on a computer, so both follow the same rules.
create table if not exists trees (id text primary key, user_id text unique not null references users on delete cascade, data jsonb not null, version int not null default 1, share jsonb, changed timestamptz not null default now());
create table if not exists chat (id bigint generated always as identity primary key, tree_id text not null references trees on delete cascade, message jsonb not null);
create table if not exists log (id bigint generated always as identity primary key, tree_id text not null references trees on delete cascade, entry jsonb not null);
create table if not exists history (id bigint generated always as identity primary key, tree_id text not null references trees on delete cascade, at timestamptz not null default now(), data jsonb not null);
create table if not exists pages (tree_id text not null references trees on delete cascade, id text not null, size int not null, at timestamptz not null default now(), primary key (tree_id, id));

-- Trees shared with a link, encrypted in the browser. We can't read these.
create table if not exists shared (path text primary key, body text not null, tag bigint not null default 1);
create table if not exists limits (key text not null, hour timestamptz not null, n int not null, primary key (key, hour));

create index if not exists chat_tree on chat (tree_id, id);
create index if not exists log_tree on log (tree_id, id);
create index if not exists history_tree on history (tree_id, id);
create index if not exists sessions_user on sessions (user_id);
create index if not exists trees_share on trees ((share->>'id'));

-- Agents from outside that somebody connected (Claude, ChatGPT, Codex...). can: what they allowed, 'write' and 'family'. Everybody can read.
create table if not exists agents (id text primary key, user_id text not null references users on delete cascade, client text not null, name text not null, host text not null, can text not null default '', made timestamptz not null default now(), used timestamptz);
-- Only hashes. turned: when a refresh token was swapped for a new one.
create table if not exists tokens (hash text primary key, agent_id text not null references agents on delete cascade, kind text not null, until timestamptz not null, turned timestamptz);
-- Programs that introduce themselves here instead of having a page that says who they are.
create table if not exists clients (id text primary key, name text not null, redirects jsonb not null, made timestamptz not null default now());
-- Somebody is being asked whether to connect an agent. Once they say yes, the same row waits for the agent with a code.
create table if not exists asks (hash text primary key, client text not null, name text not null, redirect text not null, challenge text not null, state text, can text not null, user_id text references users on delete cascade, code text unique, until timestamptz not null);
-- Every change to a tree, with what was there before. who: null for the person, or the name of the agent.
create table if not exists changes (id bigint generated always as identity primary key, tree_id text not null references trees on delete cascade, at timestamptz not null default now(), who text, agent text, what text not null, about text not null default '', patch jsonb, undone timestamptz);
-- A private address where an agent can leave files for an hour.
create table if not exists uploads (hash text primary key, tree_id text not null references trees on delete cascade, agent_id text not null references agents on delete cascade, until timestamptz not null);

create index if not exists agents_user on agents (user_id);
create index if not exists tokens_agent on tokens (agent_id);
create index if not exists changes_tree on changes (tree_id, id);

-- Bisnonno research (lib/server/research.js): whether we may add to somebody's tree. One row each time it goes on or off, and the last one is how it is. ours: we did it, and not them. why: what we said, which they read. told: when they saw that we turned it on.
create table if not exists research (id bigint generated always as identity primary key, user_id text not null references users on delete cascade, is_on boolean not null, ours boolean not null, why text not null default '', at timestamptz not null default now(), told timestamptz);
-- What opens one account to our agent, only as hashes: a code that works once, and then an hour. It's tied to the row that turned it on, so it ends with it. used: the last time we were in.
create table if not exists research_keys (hash text primary key, user_id text not null references users on delete cascade, research_id bigint not null references research on delete cascade, kind text not null, until timestamptz not null, used timestamptz);
-- Files that our agent leaves have one of those keys, and not an agent.
alter table uploads alter column agent_id drop not null;
alter table uploads add column if not exists research_key text references research_keys on delete cascade;

create index if not exists research_user on research (user_id, id);
create index if not exists research_keys_user on research_keys (user_id);
