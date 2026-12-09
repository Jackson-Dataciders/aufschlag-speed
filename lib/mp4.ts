import { createFile, MP4BoxBuffer, type Movie } from "mp4box";
import { buildFrameTimes, editInfoFromEntries } from "./frames";

const CHUNK_SIZE = 4 * 1024 * 1024;

/**
 * Reads the real presentation time (s) of every video frame from an MP4/MOV
 * file in the browser, using the sample table (stts/ctts) and the edit list.
 * Only the file's index (moov) is needed: media data is skipped where
 * mp4box allows it, so large files are not read completely.
 *
 * Returns null if the file has no readable video track (e.g. WebM).
 */
export async function readFrameTimes(file: File): Promise<number[] | null> {
  const isoFile = createFile();
  let movie: Movie | null = null;
  let failed = false;
  isoFile.onReady = (info) => {
    movie = info;
  };
  isoFile.onError = () => {
    failed = true;
  };

  let offset = 0;
  while (offset < file.size && !movie && !failed) {
    const chunk = await file.slice(offset, offset + CHUNK_SIZE).arrayBuffer();
    const next = isoFile.appendBuffer(MP4BoxBuffer.fromArrayBuffer(chunk, offset));
    // mp4box returns the next file position it needs (it may skip mdat).
    offset = next > offset ? next : offset + chunk.byteLength;
  }
  if (!movie && !failed) isoFile.flush();

  const info = movie as Movie | null;
  if (!info || failed) return null;

  const track = info.videoTracks?.[0];
  if (!track) return null;

  const trak = isoFile.getTrackById(track.id);
  const samples = trak?.samples ?? isoFile.getTrackSamplesInfo(track.id);
  if (!samples?.length) return null;

  const timescale = trak?.mdia?.mdhd?.timescale ?? track.timescale;
  const edit = editInfoFromEntries(trak?.edts?.elst?.entries, info.timescale);
  return buildFrameTimes(samples, timescale, edit);
}
