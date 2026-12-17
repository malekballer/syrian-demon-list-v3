const SCALE = 3;

export function roundScore(num: number): number {
  const str = String(num);
  if (!str.includes('e')) {
    return +(Math.round(Number(str + 'e+' + SCALE)) + 'e-' + SCALE);
  }
  const arr = str.split('e');
  const sig = Number(arr[1]) + SCALE > 0 ? '+' : '';
  return +(Math.round(Number(+arr[0] + 'e' + sig + (+arr[1] + SCALE))) + 'e-' + SCALE);
}

/** Syrian Demon List exponential formula (Rank 1 = 350, Last = 1) */
export function scoreSdl(
  rank: number,
  percent: number,
  minPercent = 0,
  totalLevels = 100
): number {
  if (percent < minPercent) return 0;
  const maxRank = Math.max(2, totalLevels);
  const k = Math.log(350) / (maxRank - 1);
  const basePoints = 350 * Math.exp(-k * (rank - 1));

  if (percent >= 100) return Math.max(0, roundScore(basePoints));

  let progressScore = basePoints * (percent / 100);
  progressScore = progressScore - progressScore / 3;
  return Math.max(0, roundScore(progressScore));
}


export function scoreForList(_listId: string, rank: number, percent: number, minPercent = 100, totalLevels = 100): number {
  return scoreSdl(rank, percent, minPercent, totalLevels);
}

