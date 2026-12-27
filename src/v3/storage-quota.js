// Reservations are shared by uploads and worker commits.
import { requireThat } from './core.js';

export function createStorageQuota({ view, maxStorage }) {
  const used = state => state.assets.reduce(
    (sum, asset) => sum + (Number.isSafeInteger(asset.bytes) ? asset.bytes : 0), 0
  );
  let reserved = 0;
  let inflight = 0;

  function reserve(req, maximum) {
    const length = req.headers['content-length'];
    const bytes = length === undefined ? maximum : Number(length);
    requireThat(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= maximum, 'Upload size invalid');
    requireThat(inflight < 2 && used(view()) + reserved + bytes <= maxStorage,
      'Storage quota or upload concurrency exceeded');
    inflight++;
    reserved += bytes;

    let closed = false;
    return {
      limit: bytes,
      close() {
        if (closed) return;
        closed = true;
        inflight--;
        reserved -= bytes;
      }
    };
  }

  function quota(state, bytes, ownReservation = 0) {
    requireThat(used(state) + reserved - ownReservation + bytes <= maxStorage,
      'Storage quota exceeded');
  }

  return { reserve, quota };
}
