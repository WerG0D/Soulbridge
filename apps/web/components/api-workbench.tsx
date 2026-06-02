'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FaSpotify, FaYoutube } from 'react-icons/fa';

type Platform = 'SPOTIFY' | 'YOUTUBE';

interface Account {
  platform: Platform;
  displayName?: string;
  email?: string;
}

interface Conversion {
  id: string;
  sourcePlatform: Platform;
  targetPlatform: Platform;
  targetPlaylistName: string;
  targetPlaylistId?: string;
  status: string;
  errorMessage?: string;
  totalItems: number;
  processedItems: number;
  highConfidence: number;
  mediumConfidence: number;
  lowConfidence: number;
  noMatch: number;
}

interface ConversionItem {
  id: string;
  sourceTitle: string;
  sourceArtist?: string;
  selectedTargetId?: string;
  selectedTargetTitle?: string;
  selectedTargetUrl?: string;
  confidence: string;
  matchScore?: number;
  needsReview: boolean;
  ignored: boolean;
  candidates?: Candidate[];
}

interface Candidate {
  id: string;
  targetExternalId: string;
  targetTitle: string;
  targetUrl?: string;
  score: number;
}

interface SourceTrack {
  externalId: string;
  title: string;
  artist?: string;
  album?: string;
  durationMs?: number;
}

interface PlaylistPreview {
  id: string;
  name: string;
  description?: string;
  owner?: string;
  imageUrl?: string;
  tracksTotal: number;
  tracks: SourceTrack[];
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';
const pollingStatuses = new Set(['PENDING', 'PROCESSING', 'CREATING_PLAYLIST']);

export function ApiWorkbench() {
  const [sourceUrl, setSourceUrl] = useState('');
  const [targetPlaylistName, setTargetPlaylistName] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [preview, setPreview] = useState<PlaylistPreview | null>(null);
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [items, setItems] = useState<ConversionItem[]>([]);
  const [message, setMessage] = useState('Paste a public Spotify playlist URL to begin.');
  const [busy, setBusy] = useState(false);
  const [lastResponse, setLastResponse] = useState('');
  const previewRef = useRef<HTMLElement | null>(null);

  const detectedSource = useMemo(() => detectSource(sourceUrl), [sourceUrl]);
  const targetPlatform = detectedSource === 'YOUTUBE' ? 'SPOTIFY' : 'YOUTUBE';
  const youtubeConnected = accounts.some((account) => account.platform === 'YOUTUBE');
  const spotifyConnected = accounts.some((account) => account.platform === 'SPOTIFY');
  const targetConnected = targetPlatform === 'YOUTUBE' ? youtubeConnected : spotifyConnected;
  const sourceConnected = true;
  const progress = conversion?.totalItems
    ? Math.round((conversion.processedItems / conversion.totalItems) * 100)
    : 0;
  const reviewItems = items.filter((item) => item.needsReview);
  const selectedTrackSet = new Set(selectedTrackIds);

  useEffect(() => {
    void loadAccounts();
  }, []);

  useEffect(() => {
    if (!sourceUrl || preview || targetPlaylistName) {
      return;
    }
    const guessedName = guessPlaylistName(sourceUrl);
    setTargetPlaylistName(guessedName ? `${guessedName} - SoulBridge` : 'SoulBridge playlist');
  }, [sourceUrl, preview, targetPlaylistName]);

  useEffect(() => {
    setPreview(null);
    setSelectedTrackIds([]);
    setConversion(null);
    setItems([]);
  }, [sourceUrl]);

  useEffect(() => {
    if (!conversion?.id || !pollingStatuses.has(conversion.status)) {
      return;
    }
    let cancelled = false;
    const interval = window.setInterval(() => {
      void refreshConversionSilently(conversion.id).catch((error) => {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : String(error));
        }
      });
    }, 2500);

    void refreshConversionSilently(conversion.id);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [conversion?.id, conversion?.status]);

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${apiUrl}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'content-type': 'application/json',
        ...init?.headers,
      },
    });
    const text = await response.text();
    const payload = text ? JSON.parse(text) : null;
    setLastResponse(JSON.stringify(payload, null, 2));
    if (!response.ok) {
      throw new Error(payload?.message ?? `Request failed with ${response.status}`);
    }
    return payload as T;
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(true);
    setMessage(label);
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function loadAccounts() {
    try {
      const data = await request<Account[]>('/auth/accounts');
      setAccounts(data);
    } catch {
      setAccounts([]);
    }
  }

  function login(platform: Platform) {
    window.location.href = `${apiUrl}/auth/${platform === 'SPOTIFY' ? 'spotify' : 'google'}/login`;
  }

  async function startConversion() {
    if (!detectedSource) {
      setMessage('Paste a valid Spotify or YouTube playlist URL.');
      return;
    }
    if (!targetConnected) {
      setMessage(`Connect ${targetPlatform} first so SoulBridge can create the destination playlist.`);
      return;
    }
    const endpoint =
      detectedSource === 'SPOTIFY'
        ? '/conversions/public-spotify-to-youtube'
        : '/conversions/public-youtube-to-spotify';
    await run(`Starting ${detectedSource} to ${targetPlatform} conversion...`, async () => {
      const data = await request<Conversion>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          sourceUrl,
          targetPlaylistName,
          selectedTrackIds,
        }),
      });
      setConversion(data);
      setItems([]);
      setMessage('Conversion started. Progress updates automatically.');
    });
  }

  async function previewPlaylist() {
    if (!detectedSource) {
      setMessage('Paste a valid Spotify or YouTube playlist URL.');
      return;
    }
    const endpoint =
      detectedSource === 'SPOTIFY'
        ? '/conversions/public-spotify-preview'
        : '/conversions/public-youtube-preview';
    await run('Loading playlist details...', async () => {
      const data = await request<PlaylistPreview>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ sourceUrl }),
      });
      setPreview(data);
      setSelectedTrackIds(data.tracks.map((track) => track.externalId));
      setTargetPlaylistName(`${data.name} - SoulBridge`);
      setMessage(`${data.tracks.length} tracks loaded. Choose what to convert.`);
      window.setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    });
  }

  async function refreshConversionSilently(conversionId: string) {
    const [nextConversion, nextItems] = await Promise.all([
      request<Conversion>(`/conversions/${conversionId}`),
      request<ConversionItem[]>(`/conversions/${conversionId}/items`),
    ]);
    setConversion(nextConversion);
    setItems(nextItems);
  }

  async function selectCandidate(item: ConversionItem, candidate: Candidate) {
    if (!conversion?.id) {
      return;
    }
    await run('Saving selected match...', async () => {
      await request<ConversionItem>(`/conversions/${conversion.id}/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          selectedTargetId: candidate.targetExternalId,
          selectedTargetTitle: candidate.targetTitle,
          selectedTargetUrl: candidate.targetUrl,
          matchScore: candidate.score,
        }),
      });
      await refreshConversionSilently(conversion.id);
    });
  }

  async function ignoreItem(item: ConversionItem) {
    if (!conversion?.id) {
      return;
    }
    await run('Ignoring track...', async () => {
      await request<ConversionItem>(`/conversions/${conversion.id}/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ignored: true }),
      });
      await refreshConversionSilently(conversion.id);
    });
  }

  async function confirmPlaylist() {
    if (!conversion?.id) {
      setMessage('Start a conversion first.');
      return;
    }
    await run(`Creating ${conversion.targetPlatform} playlist...`, async () => {
      const data = await request<Conversion>(`/conversions/${conversion.id}/confirm`, {
        method: 'POST',
      });
      setConversion(data);
      setMessage('Playlist created.');
    });
  }

  function toggleTrack(trackId: string) {
    setSelectedTrackIds((current) =>
      current.includes(trackId)
        ? current.filter((id) => id !== trackId)
        : [...current, trackId],
    );
  }

  function selectAllTracks() {
    setSelectedTrackIds(preview?.tracks.map((track) => track.externalId) ?? []);
  }

  function clearTrackSelection() {
    setSelectedTrackIds([]);
  }

  return (
    <main className="home-page">
      <header className="topbar">
        <strong>SoulBridge</strong>
        <nav>
          <PlatformButton platform="SPOTIFY" onClick={() => login('SPOTIFY')}>
            Connect Spotify
          </PlatformButton>
          <PlatformButton platform="YOUTUBE" onClick={() => login('YOUTUBE')}>
            Connect YouTube
          </PlatformButton>
        </nav>
      </header>

      <form
        className="hero-input"
        onSubmit={(event) => {
          event.preventDefault();
          void previewPlaylist();
        }}
      >
        <p className="eyebrow">Public portfolio demo</p>
        <h1>Convert a playlist between Spotify and YouTube.</h1>
        <p className="muted">
          Paste a public Spotify or YouTube playlist URL. Spotify links can be read publicly;
          YouTube public links are read with the official YouTube Data API.
        </p>
        <input
          autoFocus
          className="url-input"
          placeholder="https://open.spotify.com/playlist/... or https://youtube.com/playlist?list=..."
          value={sourceUrl}
          onChange={(event) => setSourceUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void previewPlaylist();
            }
          }}
        />
        <button className="primary-action" disabled={!sourceUrl || busy} type="submit">
          Analyze playlist
        </button>
        <div className="detected-row">
          <Status label="Detected source" value={detectedSource ?? 'Waiting for URL'} />
          <Status
            label="Destination"
            value={detectedSource ? `${targetPlatform}${targetConnected ? ' connected' : ' not connected'}` : 'Waiting for URL'}
          />
        </div>
      </form>

      {preview ? (
        <section className="panel setup-panel" ref={previewRef}>
          <h2>Playlist preview</h2>
          <div className="preview-header">
            {preview.imageUrl ? <img alt="" src={preview.imageUrl} /> : null}
            <div>
              <h3>{preview.name}</h3>
              <p className="muted">
                {preview.owner ? `By ${preview.owner} - ` : ''}
                {preview.tracks.length} loaded of {preview.tracksTotal} tracks
              </p>
              {preview.description ? <p className="muted">{preview.description}</p> : null}
            </div>
          </div>

          <div className="stats-row">
            <Status label="Selected tracks" value={`${selectedTrackIds.length}`} />
            <Status label="Destination" value="YouTube" />
          </div>

          <h2>Destination</h2>
          <div className="grid two">
            <label>
              Convert to
              <select value={targetPlatform} disabled>
                <option value="YOUTUBE">YouTube</option>
                <option value="SPOTIFY">Spotify</option>
              </select>
            </label>
            <label>
              Playlist name
              <input
                value={targetPlaylistName}
                onChange={(event) => setTargetPlaylistName(event.target.value)}
              />
            </label>
          </div>
          {!targetConnected ? (
            <p className="notice">
              Connect {targetPlatform} so SoulBridge can create the destination playlist in your
              account.
            </p>
          ) : null}
          <div className="actions">
            <button onClick={selectAllTracks} type="button">
              Select all
            </button>
            <button onClick={clearTrackSelection} type="button">
              Clear selection
            </button>
            <PlatformButton
              disabled={targetConnected}
              platform={targetPlatform}
              onClick={() => login(targetPlatform)}
            >
              {targetConnected ? `${targetPlatform} connected` : `Connect ${targetPlatform}`}
            </PlatformButton>
            <button
              onClick={startConversion}
              disabled={
                !sourceUrl ||
                !targetPlaylistName ||
                busy ||
                !sourceConnected ||
                !targetConnected ||
                selectedTrackIds.length === 0
              }
            >
              Convert playlist
            </button>
          </div>

          <div className="track-picker">
            {preview.tracks.map((track, index) => (
              <label className="track-row" key={track.externalId}>
                <input
                  checked={selectedTrackSet.has(track.externalId)}
                  onChange={() => toggleTrack(track.externalId)}
                  type="checkbox"
                />
                <span className="track-index">{index + 1}</span>
                <span>
                  <strong>{track.title}</strong>
                  <small>
                    {track.artist ?? 'Unknown artist'}
                    {track.album ? ` - ${track.album}` : ''}
                  </small>
                </span>
                <span className="track-duration">{formatDuration(track.durationMs)}</span>
              </label>
            ))}
          </div>
        </section>
      ) : null}

      {conversion ? (
        <section className="panel">
          <h2>Conversion progress</h2>
          <div className="summary">
            <p>
              <strong>Status:</strong> {conversion.status}
            </p>
            <p>
              <strong>Progress:</strong> {conversion.processedItems}/{conversion.totalItems} (
              {progress}%)
            </p>
            <progress value={progress} max={100} />
            <p>
              High {conversion.highConfidence} | Medium {conversion.mediumConfidence} | Low{' '}
              {conversion.lowConfidence} | None {conversion.noMatch}
            </p>
            {conversion.errorMessage ? <p className="error">{conversion.errorMessage}</p> : null}
            {conversion.targetPlaylistId ? (
              <p>
                Created playlist id: <code>{conversion.targetPlaylistId}</code>
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {items.length ? (
        <section className="panel">
          <h2>Review matches</h2>
          <p className="muted">
            Review is optional. If you do nothing, SoulBridge uses the highest-score candidate.
          </p>
          {reviewItems.length ? (
            <div className="review-list">
              {reviewItems.map((item) => (
                <article className="review-item" key={item.id}>
                  <h3>{item.sourceTitle}</h3>
                  <p className="muted">
                    {item.sourceArtist ?? 'Unknown artist'} - {item.confidence} -{' '}
                    {Math.round((item.matchScore ?? 0) * 100)}%
                  </p>
                  <p>Current match: {item.selectedTargetTitle ?? 'No match selected'}</p>
                  <div className="actions">
                    {(item.candidates ?? []).slice(0, 4).map((candidate) => (
                      <button key={candidate.id} onClick={() => selectCandidate(item, candidate)}>
                        {candidate.targetTitle} ({Math.round(candidate.score * 100)}%)
                      </button>
                    ))}
                    <button onClick={() => ignoreItem(item)}>Ignore track</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p>No review items right now.</p>
          )}
          <button onClick={confirmPlaylist} disabled={busy}>
            Create {conversion?.targetPlatform ?? targetPlatform} playlist
          </button>
        </section>
      ) : null}

      <section className="panel">
        <h2>Status</h2>
        <p>{busy ? 'Loading...' : message}</p>
        <details>
          <summary>Last API response</summary>
          <pre>{lastResponse || 'No response yet.'}</pre>
        </details>
      </section>

      <footer className="legal-footer">
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
        <a href="mailto:davigwerneck@gmail.com">Contact</a>
      </footer>
    </main>
  );
}

function detectSource(value: string): Platform | null {
  try {
    const url = new URL(value.trim());
    const isSpotify = url.hostname === 'open.spotify.com';
    const isYoutube =
      url.hostname === 'www.youtube.com' ||
      url.hostname === 'youtube.com' ||
      url.hostname === 'music.youtube.com' ||
      url.hostname === 'youtu.be';
    const segments = url.pathname.split('/').filter(Boolean);
    if (isSpotify && segments.includes('playlist')) {
      return 'SPOTIFY';
    }
    if (isYoutube && url.searchParams.has('list')) {
      return 'YOUTUBE';
    }
  } catch {
    if (/open\.spotify\.com\/.+playlist\/[A-Za-z0-9]+/.test(value)) {
      return 'SPOTIFY';
    }
    if (/(youtube\.com|youtu\.be).*[?&]list=([A-Za-z0-9_-]+)/.test(value)) {
      return 'YOUTUBE';
    }
  }
  if (/open\.spotify\.com\/playlist\/[A-Za-z0-9]+/.test(value)) {
    return 'SPOTIFY';
  }
  if (/(youtube\.com|youtu\.be).*[?&]list=([A-Za-z0-9_-]+)/.test(value)) {
    return 'YOUTUBE';
  }
  return null;
}

function guessPlaylistName(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname.includes('spotify.com')) {
      const id = url.pathname.split('/').filter(Boolean).pop();
      return id ? `Spotify playlist ${id.slice(0, 8)}` : '';
    }
    const youtubeId = url.searchParams.get('list');
    return youtubeId ? `YouTube playlist ${youtubeId.slice(0, 8)}` : '';
  } catch {
    return '';
  }
}

function formatDuration(durationMs?: number) {
  if (!durationMs) {
    return '--:--';
  }
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function Status({ label, value }: { label: string; value: string }) {
  return (
    <div className="status">
      <strong>{label}</strong>
      <span>{value}</span>
    </div>
  );
}

function PlatformButton({
  platform,
  children,
  onClick,
  disabled,
}: {
  platform: Platform;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={platform === 'SPOTIFY' ? 'platform-button spotify' : 'platform-button youtube'}
      disabled={disabled}
      onClick={onClick}
    >
      {platform === 'SPOTIFY' ? <SpotifyIcon /> : <YoutubeIcon />}
      <span>{children}</span>
    </button>
  );
}

function SpotifyIcon() {
  return <FaSpotify aria-hidden="true" />;
}

function YoutubeIcon() {
  return <FaYoutube aria-hidden="true" />;
}
