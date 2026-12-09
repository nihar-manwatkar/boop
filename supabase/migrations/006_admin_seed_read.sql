-- Allow admins to read all seed chats for ops health metrics.
drop policy if exists "Own seed messages read" on public.seed_messages;
create policy "Own or admin seed messages read"
  on public.seed_messages for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.seed_matches sm
      where sm.id = seed_match_id and sm.user_id = auth.uid()
    )
  );
