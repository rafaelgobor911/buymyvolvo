-- Phase 16.4: assisted suggestions. The hashtag API never says who posted, and
-- captions rarely mention the account, so the admin opens the post, reads the
-- @ on it and types it (or skips the post). Each hashtag post records when it
-- was looked at, so the list of "listings without an account" only shows the
-- ones nobody has looked at yet; a new post of the same car brings the listing
-- back. The account typed becomes a suggestion (source_suggestions) with the
-- post as evidence (source_suggestion_posts): the follow decision stays the
-- same as for the accounts found in captions.

alter table public.raw_posts
  add column author_checked_at timestamptz,
  add column author_checked_by text;
