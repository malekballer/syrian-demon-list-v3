type Victor = { id?: string; uploadedAt?: string | null; createdAt?: string | null };

function time(value?: string | null) {
  const timestamp = Date.parse(value ?? '');
  return Number.isFinite(timestamp) ? timestamp : Infinity;
}

// A submission timestamp cannot establish an earlier upload than a known date.
export function victorOrder(a: Victor, b: Victor) {
  return time(a.uploadedAt) - time(b.uploadedAt)
    || time(a.createdAt) - time(b.createdAt)
    || (a.id ?? '').localeCompare(b.id ?? '');
}
