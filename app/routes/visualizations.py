"""
Audio visualization generator — produces spectrogram, chromagram, waveform,
onset strength, tempogram, and frequency band charts using librosa + matplotlib.
Images are saved as PNGs and served via the API.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, Upload
from app.auth import get_current_user
import os
import hashlib
import time
import re

router = APIRouter(prefix="/viz", tags=["visualizations"])

VIZ_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "viz_cache")
os.makedirs(VIZ_DIR, exist_ok=True)

# Dark theme colors matching the frontend
BG_COLOR = "#0a0a0e"
ACCENT = "#a855f7"
ACCENT2 = "#6366f1"
GRID_COLOR = "#1a1a2e"
TEXT_COLOR = "#ffffff"
DIM_TEXT = "#666680"

# Colormap for spectrograms — purple/indigo gradient matching the app theme
CMAP_NAME = "inferno"  # Will also create a custom one


def _ensure_ffmpeg():
    try:
        import imageio_ffmpeg
        ffmpeg_dir = os.path.dirname(imageio_ffmpeg.get_ffmpeg_exe())
        if ffmpeg_dir not in os.environ.get("PATH", ""):
            os.environ["PATH"] = ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")
    except ImportError:
        pass


def _get_audio(source_type: str, source_id: int, db: Session):
    """Load audio data from a Track or Upload."""
    import librosa
    _ensure_ffmpeg()

    if source_type == "upload":
        item = db.query(Upload).filter(Upload.id == source_id).first()
        if not item:
            raise HTTPException(404, "Upload not found")
        if not os.path.exists(item.file_path):
            raise HTTPException(404, "Audio file missing from disk")
        y, sr = librosa.load(item.file_path, sr=22050, mono=True)
        return y, sr, item
    elif source_type == "track":
        item = db.query(Track).filter(Track.id == source_id).first()
        if not item:
            raise HTTPException(404, "Track not found")
        # Tracks from Spotify don't have local files — check for preview or linked upload
        if hasattr(item, "file_path") and item.file_path and os.path.exists(item.file_path):
            y, sr = librosa.load(item.file_path, sr=22050, mono=True)
            return y, sr, item
        raise HTTPException(400, "Track has no local audio file. Upload a file or use /viz/upload/{id}/ endpoints.")
    raise HTTPException(400, f"Invalid source type: {source_type}")


def _cache_path(source_type: str, source_id: int, viz_type: str) -> str:
    key = f"{source_type}_{source_id}_{viz_type}"
    return os.path.join(VIZ_DIR, f"{key}.png")


def _is_cached(path: str, max_age: int = 86400 * 7) -> bool:
    if not os.path.exists(path):
        return False
    return (time.time() - os.path.getmtime(path)) < max_age


def _style_axes(ax, title: str = ""):
    """Apply dark theme styling to axes."""
    ax.set_facecolor(BG_COLOR)
    ax.tick_params(colors=DIM_TEXT, which="both", labelsize=9)
    for spine in ax.spines.values():
        spine.set_color(GRID_COLOR)
    if title:
        ax.set_title(title, color=TEXT_COLOR, fontsize=14, fontweight="bold", pad=12)
    ax.xaxis.label.set_color(DIM_TEXT)
    ax.yaxis.label.set_color(DIM_TEXT)


def _save_fig(fig, path: str):
    fig.savefig(path, dpi=220, bbox_inches="tight", facecolor=BG_COLOR, edgecolor="none", pad_inches=0.22)
    import matplotlib.pyplot as plt
    plt.close(fig)


# ─── Visualization generators ───

def _gen_mel_spectrogram(y, sr, path: str):
    import librosa
    import librosa.display
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np
    from matplotlib.colors import LinearSegmentedColormap

    # Custom purple colormap
    colors = ["#0a0a0e", "#1a0a3e", "#3b1080", "#6366f1", "#a855f7", "#d8b4fe", "#faf5ff"]
    cmap = LinearSegmentedColormap.from_list("purple_viz", colors, N=256)

    fig, ax = plt.subplots(figsize=(14, 5))
    fig.patch.set_facecolor(BG_COLOR)

    S = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=128, fmax=sr // 2)
    S_dB = librosa.power_to_db(S, ref=np.max)

    img = librosa.display.specshow(S_dB, sr=sr, x_axis="time", y_axis="mel", ax=ax, cmap=cmap, fmax=sr // 2)
    cb = fig.colorbar(img, ax=ax, format="%+2.0f dB", pad=0.02)
    cb.ax.yaxis.set_tick_params(color=DIM_TEXT)
    cb.ax.yaxis.label.set_color(DIM_TEXT)
    plt.setp(cb.ax.yaxis.get_ticklabels(), color=DIM_TEXT)
    cb.outline.set_edgecolor(GRID_COLOR)
    _style_axes(ax, "Mel Spectrogram")
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Frequency (Hz)")

    _save_fig(fig, path)


def _gen_chromagram(y, sr, path: str):
    import librosa
    import librosa.display
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np
    from matplotlib.colors import LinearSegmentedColormap

    colors = ["#0a0a0e", "#1a1040", "#4c1d95", "#7c3aed", "#a855f7", "#c084fc", "#e9d5ff"]
    cmap = LinearSegmentedColormap.from_list("chroma_viz", colors, N=256)

    fig, ax = plt.subplots(figsize=(14, 4))
    fig.patch.set_facecolor(BG_COLOR)

    chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
    img = librosa.display.specshow(chroma, sr=sr, x_axis="time", y_axis="chroma", ax=ax, cmap=cmap)
    cb = fig.colorbar(img, ax=ax, pad=0.02)
    cb.ax.yaxis.set_tick_params(color=DIM_TEXT)
    plt.setp(cb.ax.yaxis.get_ticklabels(), color=DIM_TEXT)
    cb.outline.set_edgecolor(GRID_COLOR)
    _style_axes(ax, "Chromagram — Pitch Classes Over Time")
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Pitch Class")

    _save_fig(fig, path)


def _gen_waveform(y, sr, path: str):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    fig, ax = plt.subplots(figsize=(14, 3))
    fig.patch.set_facecolor(BG_COLOR)

    times = np.linspace(0, len(y) / sr, num=len(y))

    # Fill waveform with gradient effect
    ax.fill_between(times, y, alpha=0.6, color=ACCENT)
    ax.fill_between(times, -np.abs(y), alpha=0.3, color=ACCENT2)
    ax.plot(times, y, color=ACCENT, linewidth=0.3, alpha=0.8)

    ax.set_xlim(0, len(y) / sr)
    _style_axes(ax, "Waveform")
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Amplitude")
    ax.axhline(y=0, color=GRID_COLOR, linewidth=0.5)

    _save_fig(fig, path)


def _gen_onset_strength(y, sr, path: str):
    import librosa
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    fig, ax = plt.subplots(figsize=(14, 3))
    fig.patch.set_facecolor(BG_COLOR)

    onset_env = librosa.onset.onset_strength(y=y, sr=sr)
    times = librosa.times_like(onset_env, sr=sr)

    ax.fill_between(times, onset_env, alpha=0.5, color="#22c55e")
    ax.plot(times, onset_env, color="#22c55e", linewidth=1)

    # Mark detected onsets
    onset_frames = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr)
    onset_times = librosa.frames_to_time(onset_frames, sr=sr)
    ax.vlines(onset_times, 0, onset_env.max(), color="#ef4444", alpha=0.4, linewidth=0.5, label="Onsets")

    ax.set_xlim(0, times[-1])
    _style_axes(ax, "Onset Strength — Attack Transients")
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Strength")
    ax.legend(loc="upper right", facecolor=BG_COLOR, edgecolor=GRID_COLOR, labelcolor=DIM_TEXT)

    _save_fig(fig, path)


def _gen_tempogram(y, sr, path: str):
    import librosa
    import librosa.display
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.colors import LinearSegmentedColormap

    colors = ["#0a0a0e", "#0a1a3e", "#1e40af", "#3b82f6", "#60a5fa", "#93c5fd", "#dbeafe"]
    cmap = LinearSegmentedColormap.from_list("tempo_viz", colors, N=256)

    fig, ax = plt.subplots(figsize=(14, 4))
    fig.patch.set_facecolor(BG_COLOR)

    onset_env = librosa.onset.onset_strength(y=y, sr=sr)
    tempogram = librosa.feature.tempogram(onset_envelope=onset_env, sr=sr)

    img = librosa.display.specshow(tempogram, sr=sr, x_axis="time", y_axis="tempo", ax=ax, cmap=cmap)
    cb = fig.colorbar(img, ax=ax, pad=0.02)
    cb.ax.yaxis.set_tick_params(color=DIM_TEXT)
    plt.setp(cb.ax.yaxis.get_ticklabels(), color=DIM_TEXT)
    cb.outline.set_edgecolor(GRID_COLOR)
    _style_axes(ax, "Tempogram — Tempo Variation Over Time")
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("BPM")

    _save_fig(fig, path)


def _gen_harmonic_percussive(y, sr, path: str):
    import librosa
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    fig, axes = plt.subplots(2, 1, figsize=(14, 5), sharex=True)
    fig.patch.set_facecolor(BG_COLOR)

    y_harmonic, y_percussive = librosa.effects.hpss(y)
    times = np.linspace(0, len(y) / sr, num=len(y))

    # Harmonic
    axes[0].fill_between(times, y_harmonic, alpha=0.5, color="#a855f7")
    axes[0].plot(times, y_harmonic, color="#a855f7", linewidth=0.3)
    _style_axes(axes[0], "Harmonic Component")
    axes[0].set_ylabel("Amplitude")
    axes[0].set_xlim(0, len(y) / sr)

    # Percussive
    axes[1].fill_between(times, y_percussive, alpha=0.5, color="#f97316")
    axes[1].plot(times, y_percussive, color="#f97316", linewidth=0.3)
    _style_axes(axes[1], "Percussive Component")
    axes[1].set_xlabel("Time (s)")
    axes[1].set_ylabel("Amplitude")
    axes[1].set_xlim(0, len(y) / sr)

    fig.tight_layout(pad=1.5)
    _save_fig(fig, path)


def _gen_frequency_bands(y, sr, path: str):
    import librosa
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 5), gridspec_kw={"width_ratios": [1.2, 1]})
    fig.patch.set_facecolor(BG_COLOR)

    S = np.abs(librosa.stft(y))
    freqs = librosa.fft_frequencies(sr=sr)

    bands = {
        "Sub-Bass\n(20-80 Hz)": (20, 80),
        "Bass\n(80-250 Hz)": (80, 250),
        "Low-Mids\n(250-1k Hz)": (250, 1000),
        "Mids\n(1k-4k Hz)": (1000, 4000),
        "High-Mids\n(4k-8k Hz)": (4000, 8000),
        "Highs\n(8k+ Hz)": (8000, sr // 2),
    }

    band_energies = []
    band_labels = []
    band_colors = ["#7c3aed", "#8b5cf6", "#a855f7", "#c084fc", "#d8b4fe", "#6366f1"]

    for label, (lo, hi) in bands.items():
        mask = (freqs >= lo) & (freqs < hi)
        energy = float(np.mean(S[mask])) if mask.any() else 0
        band_energies.append(energy)
        band_labels.append(label)

    total = sum(band_energies) + 1e-10
    band_pcts = [e / total * 100 for e in band_energies]

    # Bar chart
    bars = ax1.barh(range(len(band_labels)), band_pcts, color=band_colors, height=0.6, alpha=0.85)
    ax1.set_yticks(range(len(band_labels)))
    ax1.set_yticklabels(band_labels, fontsize=9)
    ax1.invert_yaxis()
    _style_axes(ax1, "Frequency Band Distribution")
    ax1.set_xlabel("Energy (%)")

    # Add percentage labels
    for bar, pct in zip(bars, band_pcts):
        ax1.text(bar.get_width() + 0.5, bar.get_y() + bar.get_height() / 2,
                 f"{pct:.1f}%", va="center", ha="left", color=TEXT_COLOR, fontsize=10, fontweight="bold")

    # Donut chart
    wedges, texts, autotexts = ax2.pie(
        band_pcts, labels=None, colors=band_colors, autopct=lambda p: f"{p:.0f}%" if p > 3 else "",
        startangle=90, pctdistance=0.75,
        wedgeprops={"width": 0.4, "edgecolor": BG_COLOR, "linewidth": 2}
    )
    for t in autotexts:
        t.set_color(TEXT_COLOR)
        t.set_fontsize(9)
        t.set_fontweight("bold")

    # Center label
    ax2.text(0, 0, "FREQ\nPROFILE", ha="center", va="center", color=TEXT_COLOR, fontsize=11, fontweight="bold")
    ax2.set_facecolor(BG_COLOR)
    ax2.set_title("Energy Distribution", color=TEXT_COLOR, fontsize=14, fontweight="bold", pad=12)

    # Legend
    short_labels = ["Sub-Bass", "Bass", "Low-Mids", "Mids", "High-Mids", "Highs"]
    ax2.legend(short_labels, loc="lower center", bbox_to_anchor=(0.5, -0.12),
               ncol=3, facecolor=BG_COLOR, edgecolor=GRID_COLOR, labelcolor=DIM_TEXT, fontsize=8)

    fig.tight_layout(pad=2)
    _save_fig(fig, path)


def _gen_spectral_contrast(y, sr, path: str):
    import librosa
    import librosa.display
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.colors import LinearSegmentedColormap

    colors = ["#0a0a0e", "#1a0a2e", "#4c1d95", "#7c3aed", "#a855f7", "#d8b4fe", "#faf5ff"]
    cmap = LinearSegmentedColormap.from_list("contrast_viz", colors, N=256)

    fig, ax = plt.subplots(figsize=(14, 4))
    fig.patch.set_facecolor(BG_COLOR)

    contrast = librosa.feature.spectral_contrast(y=y, sr=sr)
    img = librosa.display.specshow(contrast, sr=sr, x_axis="time", ax=ax, cmap=cmap)
    cb = fig.colorbar(img, ax=ax, pad=0.02)
    cb.ax.yaxis.set_tick_params(color=DIM_TEXT)
    plt.setp(cb.ax.yaxis.get_ticklabels(), color=DIM_TEXT)
    cb.outline.set_edgecolor(GRID_COLOR)
    _style_axes(ax, "Spectral Contrast — Tonal vs Noise per Band")
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Frequency Band")

    _save_fig(fig, path)


# Map of viz types to generators
VIZ_GENERATORS = {
    "spectrogram": _gen_mel_spectrogram,
    "chromagram": _gen_chromagram,
    "waveform": _gen_waveform,
    "onset": _gen_onset_strength,
    "tempogram": _gen_tempogram,
    "harmonic_percussive": _gen_harmonic_percussive,
    "frequency_bands": _gen_frequency_bands,
    "spectral_contrast": _gen_spectral_contrast,
}


def _norm_text(s: str) -> str:
    s = (s or "").lower().strip()
    s = re.sub(r"\(.*?\)", "", s)
    s = re.sub(r"\b(feat\.?|ft\.?)\b", "", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _token_overlap(a: str, b: str) -> float:
    ta = set(_norm_text(a).split())
    tb = set(_norm_text(b).split())
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / max(1, len(ta | tb))


def _pick_deezer_candidate(track: Track, rows: list) -> tuple[dict | None, float, str]:
    best = None
    best_score = -1.0
    best_reason = ""
    t_title = track.title or ""
    t_artist = track.artist or ""
    t_dur = int(track.duration_ms or 0)

    for row in rows or []:
        d_title = row.get("title") or ""
        d_artist = ((row.get("artist") or {}) or {}).get("name") or ""
        d_dur = int((row.get("duration") or 0) * 1000)

        title_score = _token_overlap(t_title, d_title)
        artist_score = _token_overlap(t_artist, d_artist)

        duration_score = 0.4
        if t_dur and d_dur:
            delta = abs(t_dur - d_dur)
            if delta <= 2000:
                duration_score = 1.0
            elif delta <= 5000:
                duration_score = 0.85
            elif delta <= 10000:
                duration_score = 0.65
            elif delta <= 20000:
                duration_score = 0.45
            else:
                duration_score = 0.2

        score = 0.55 * title_score + 0.35 * artist_score + 0.10 * duration_score

        if score > best_score:
            best = row
            best_score = score
            best_reason = f"title={title_score:.2f},artist={artist_score:.2f},duration={duration_score:.2f}"

    return best, max(0.0, min(1.0, best_score)), best_reason


def _resolve_track_audio(track: Track, track_id: int) -> dict:
    """Resolve best available audio source for a track with confidence metadata."""
    import httpx

    # 1) Local file (highest confidence)
    if hasattr(track, "file_path") and track.file_path and os.path.exists(str(track.file_path)):
        return {
            "provider": "local",
            "audio_path": str(track.file_path),
            "confidence": 1.0,
            "reason": "local_file",
            "preview_url": None,
        }

    # 2) Spotify preview URL
    if track.preview_url:
        return {
            "provider": "spotify",
            "audio_path": None,
            "confidence": 1.0,
            "reason": "spotify_preview_url",
            "preview_url": track.preview_url,
        }

    # 3) Deezer fallback via strict candidate scoring
    try:
        q = f"{track.title or ''} {track.artist or ''}".strip()
        dz = httpx.get(f"https://api.deezer.com/search?q={q}&limit=8", timeout=12)
        rows = dz.json().get("data", []) if dz.status_code == 200 else []
        cand, conf, reason = _pick_deezer_candidate(track, rows)
        if cand and cand.get("preview") and conf >= 0.55:
            return {
                "provider": "deezer",
                "audio_path": None,
                "confidence": round(conf, 3),
                "reason": reason,
                "preview_url": cand.get("preview"),
                "candidate": {
                    "title": cand.get("title"),
                    "artist": ((cand.get("artist") or {}) or {}).get("name"),
                    "duration_sec": cand.get("duration"),
                    "id": cand.get("id"),
                },
            }
    except Exception:
        pass

    return {
        "provider": "none",
        "audio_path": None,
        "confidence": 0.0,
        "reason": "no_matching_preview_source",
        "preview_url": None,
    }


# ─── Endpoints ───

@router.get("/track/{track_id}/{viz_type}")
def get_track_viz(
    track_id: int,
    viz_type: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate visualization for a Spotify track using its preview URL."""
    if viz_type not in VIZ_GENERATORS:
        raise HTTPException(400, f"Unknown viz type: {viz_type}. Available: {list(VIZ_GENERATORS.keys())}")

    cache = _cache_path("track", track_id, viz_type)
    if _is_cached(cache):
        return FileResponse(cache, media_type="image/png")

    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(404, "Track not found")

    source = _resolve_track_audio(track, track_id)
    audio_path = source.get("audio_path")

    # Preview sources are downloaded into cache and reused
    if not audio_path and source.get("preview_url"):
        import httpx
        source_sig = hashlib.md5(f"{source.get('provider')}|{source.get('preview_url')}".encode()).hexdigest()[:12]
        tmp_path = os.path.join(VIZ_DIR, f"preview_{track_id}_{source_sig}.mp3")
        if os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 1000:
            audio_path = tmp_path
        else:
            try:
                resp = httpx.get(source.get("preview_url"), timeout=15, follow_redirects=True)
                resp.raise_for_status()
                with open(tmp_path, "wb") as f:
                    f.write(resp.content)
                audio_path = tmp_path
            except Exception:
                audio_path = None

    if not audio_path:
        raise HTTPException(400, f"No audio source available for this track. provider={source.get('provider')} confidence={source.get('confidence')}")

    import librosa
    _ensure_ffmpeg()
    y, sr = librosa.load(audio_path, sr=22050, mono=True)
    VIZ_GENERATORS[viz_type](y, sr, cache)
    return FileResponse(cache, media_type="image/png")


@router.get("/track-meta/{track_id}")
def get_track_all_viz(
    track_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return URLs for all available visualizations for a track."""
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(404, "Track not found")
    base = f"/viz/track/{track_id}"
    source = _resolve_track_audio(track, track_id)
    return {
        "track_id": track_id,
        "source": {
            "provider": source.get("provider"),
            "confidence": source.get("confidence"),
            "reason": source.get("reason"),
            "candidate": source.get("candidate"),
        },
        "visualizations": {vtype: f"{base}/{vtype}" for vtype in VIZ_GENERATORS},
        "available_types": list(VIZ_GENERATORS.keys()),
    }


@router.get("/upload/{upload_id}/{viz_type}")
def get_upload_viz(
    upload_id: int,
    viz_type: str,
    token: str = Query(None, description="JWT token (alternative to Authorization header)"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate and return a visualization image for an uploaded track."""
    if viz_type not in VIZ_GENERATORS:
        raise HTTPException(400, f"Unknown viz type: {viz_type}. Available: {list(VIZ_GENERATORS.keys())}")

    cache = _cache_path("upload", upload_id, viz_type)
    if _is_cached(cache):
        return FileResponse(cache, media_type="image/png")

    y, sr, item = _get_audio("upload", upload_id, db)
    VIZ_GENERATORS[viz_type](y, sr, cache)
    return FileResponse(cache, media_type="image/png")


@router.get("/upload/{upload_id}/all")
def get_upload_all_viz(
    upload_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return URLs for all available visualizations for an upload."""
    item = db.query(Upload).filter(Upload.id == upload_id).first()
    if not item:
        raise HTTPException(404, "Upload not found")

    base = f"/viz/upload/{upload_id}"
    return {
        "upload_id": upload_id,
        "visualizations": {
            vtype: f"{base}/{vtype}" for vtype in VIZ_GENERATORS
        },
        "available_types": list(VIZ_GENERATORS.keys()),
    }


@router.get("/types")
def list_viz_types():
    """List all available visualization types."""
    descriptions = {
        "spectrogram": "Mel Spectrogram — frequency content over time, shows energy across the frequency spectrum",
        "chromagram": "Chromagram — pitch classes (C through B) over time, reveals harmonic and melodic patterns",
        "waveform": "Waveform — raw amplitude over time, shows dynamics and structure",
        "onset": "Onset Strength — attack transients, shows where beats and note attacks land",
        "tempogram": "Tempogram — tempo estimation over time, reveals tempo changes and stability",
        "harmonic_percussive": "Harmonic/Percussive Separation — splits audio into tonal and rhythmic components",
        "frequency_bands": "Frequency Band Analysis — energy distribution across sub-bass, bass, mids, and highs",
        "spectral_contrast": "Spectral Contrast — difference between peaks and valleys in each frequency band",
    }
    return {"types": {k: descriptions.get(k, "") for k in VIZ_GENERATORS}}
