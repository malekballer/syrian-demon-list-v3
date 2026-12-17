export function updatePlayer(supabase, player, patch) {
  return supabase.from('players').update(patch).eq('id', player.id);
}

export function updateRank(supabase, entry, rank) {
  return supabase
    .from('list_entries')
    .update({ aredl_rank: rank })
    .eq('list_id', entry.list_id)
    .eq('demon_id', entry.demon_id);
}
