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

// Discord returns current membership, not the order roles were assigned.
export function firstGovernorate(saved, regions) {
  const active = new Set(regions.filter(Boolean));
  if (active.has(saved)) return saved;
  return active.size === 1 ? [...active][0] : undefined;
}
